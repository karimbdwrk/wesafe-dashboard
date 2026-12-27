// Serveur uniquement (route /api/admin/gifts) : clé service role.
import type Stripe from "stripe";

import { COMPANY_PLANS } from "@/lib/billing/plans";
import { centerPriceId, companyPriceId, vatTaxRateId } from "@/lib/billing/stripe-prices";
import {
  CENTER_PLAN_LABELS,
  type CenterPlanKey,
  centerPlanFromPrice,
  storedCenterCustomer,
  syncCenterSubscription,
} from "@/lib/stripe/center-billing";
import { type CompanyPlanKey, companyPlanOf, syncCompanySubscription } from "@/lib/stripe/company-billing";
import { INVOICE_LOCALES } from "@/lib/stripe/invoice-locale";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Gestes commerciaux (admin) : mois d'abonnement offerts, via Stripe.
 *   • Sans abonnement : création d'un abonnement à la formule choisie avec N mois
 *     d'essai gratuit, sans carte. À l'échéance, sans carte enregistrée, Stripe
 *     l'annule (le compte repasse en Standard par le webhook) ; avec une carte
 *     ajoutée dans « Gérer mon abonnement », il continue en payant.
 *   • Abonnement en cours de la même formule : la prochaine échéance est
 *     repoussée de N mois (période d'essai jusqu'à la nouvelle date, sans prorata).
 *   • Abonnement d'une autre formule : refusé (changer d'abord la formule).
 * La formule est appliquée tout de suite (le webhook ne traite pas la création
 * d'un abonnement) puis suivie par les événements Stripe habituels.
 */

export class GiftError extends Error {}

const ACTIVE: Stripe.Subscription.Status[] = ["active", "trialing", "past_due"];
const COMPANY_LABELS = { standard_plus: COMPANY_PLANS.standard_plus.label, premium: COMPANY_PLANS.premium.label };

function addMonths(fromSeconds: number, months: number) {
  const d = new Date(fromSeconds * 1000);
  d.setMonth(d.getMonth() + months);
  return Math.floor(d.getTime() / 1000);
}

/** Fin de la période en cours (essai compris) d'un abonnement, en secondes. */
function periodEnd(sub: Stripe.Subscription) {
  return Math.max(sub.trial_end ?? 0, sub.items.data[0]?.current_period_end ?? 0, Math.floor(Date.now() / 1000));
}

async function validCustomer(id: string | null | undefined) {
  if (!id) return null;
  try {
    const c = await stripe.customers.retrieve(id);
    return c.deleted ? null : id;
  } catch {
    // Client d'un autre mode Stripe (test → live)
    return null;
  }
}

export type SubscriptionState = { plan: string; status: string; ends_at: string | null; gift: boolean } | null;

const stateOf = (sub: Stripe.Subscription | undefined, plan: string | null): SubscriptionState =>
  sub && plan
    ? {
        plan,
        status: sub.status,
        ends_at: new Date(periodEnd(sub) * 1000).toISOString(),
        gift: sub.metadata?.gift === "true",
      }
    : null;

// ─── Entreprises ─────────────────────────────────────────────────────────────

async function companyCustomer(companyId: string, create: boolean) {
  const { data: company } = await supabaseAdmin
    .from("companies")
    .select("id, name, email, stripe_customer_id")
    .eq("id", companyId)
    .maybeSingle();
  if (!company) throw new GiftError("Entreprise introuvable.");
  let customerId = await validCustomer(company.stripe_customer_id);
  if (!customerId && create) {
    const customer = await stripe.customers.create({
      name: company.name ?? undefined,
      email: company.email ?? undefined,
      metadata: { company_id: companyId },
      preferred_locales: INVOICE_LOCALES,
    });
    customerId = customer.id;
    await supabaseAdmin.from("companies").update({ stripe_customer_id: customerId }).eq("id", companyId);
  }
  return customerId;
}

async function companySubscription(customerId: string | null, companyId: string) {
  if (!customerId) return undefined;
  const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
  return data.find(
    (s) =>
      ACTIVE.includes(s.status) &&
      !s.metadata?.center_id &&
      (!s.metadata?.company_id || s.metadata.company_id === companyId),
  );
}

export async function companySubscriptionState(companyId: string): Promise<SubscriptionState> {
  const sub = await companySubscription(await companyCustomer(companyId, false), companyId);
  return stateOf(sub, sub ? companyPlanOf(sub) : null);
}

export async function giftCompanyMonths(companyId: string, plan: CompanyPlanKey, months: number) {
  const priceId = await companyPriceId(plan, "monthly");
  const customerId = await companyCustomer(companyId, true);
  if (!customerId) throw new GiftError("Client Stripe introuvable.");

  const current = await companySubscription(customerId, companyId);
  let sub: Stripe.Subscription;
  if (current) {
    const currentPlan = companyPlanOf(current);
    if (currentPlan !== plan) {
      throw new GiftError(
        `Cette entreprise a un abonnement ${currentPlan ? COMPANY_LABELS[currentPlan] : "en cours"} : offrez des mois de cette formule.`,
      );
    }
    sub = await stripe.subscriptions.update(current.id, {
      trial_end: addMonths(periodEnd(current), months),
      proration_behavior: "none",
    });
  } else {
    sub = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      default_tax_rates: [await vatTaxRateId()],
      trial_end: addMonths(Math.floor(Date.now() / 1000), months),
      trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
      payment_settings: { save_default_payment_method: "on_subscription" },
      metadata: { company_id: companyId, plan_key: plan, cycle: "monthly", gift: "true" },
    });
  }
  // Formule, suivi et crédits Last Minute du mois si Premium offert
  await syncCompanySubscription(sub, companyId);
  return { label: `${months} mois ${COMPANY_LABELS[plan]}`, state: stateOf(sub, plan) };
}

// ─── Centres de formation ────────────────────────────────────────────────────

async function centerCustomer(centerId: string, create: boolean) {
  let customerId = await storedCenterCustomer(centerId);
  if (!customerId && create) {
    const { data: center } = await supabaseAdmin
      .from("training_centers")
      .select("id, name, email")
      .eq("id", centerId)
      .maybeSingle();
    if (!center) throw new GiftError("Centre de formation introuvable.");
    const customer = await stripe.customers.create({
      name: center.name ?? undefined,
      email: center.email ?? undefined,
      metadata: { center_id: centerId, account_type: "center" },
      preferred_locales: INVOICE_LOCALES,
    });
    customerId = customer.id;
    const { error } = await supabaseAdmin
      .from("training_center_billing")
      .upsert({ center_id: centerId, stripe_customer_id: customerId, updated_at: new Date().toISOString() });
    if (error) throw new GiftError("Impossible d'enregistrer le client Stripe du centre.");
  }
  return customerId;
}

async function centerSubscription(customerId: string | null) {
  if (!customerId) return undefined;
  const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
  return data.find((s) => ACTIVE.includes(s.status));
}

const centerPlanOf = (sub: Stripe.Subscription) => centerPlanFromPrice(sub.items.data[0]?.price)?.plan ?? null;

export async function centerSubscriptionState(centerId: string): Promise<SubscriptionState> {
  const sub = await centerSubscription(await centerCustomer(centerId, false));
  return stateOf(sub, sub ? centerPlanOf(sub) : null);
}

export async function giftCenterMonths(centerId: string, plan: CenterPlanKey, months: number) {
  const priceId = await centerPriceId(plan, "monthly");
  const customerId = await centerCustomer(centerId, true);
  if (!customerId) throw new GiftError("Client Stripe introuvable.");

  const current = await centerSubscription(customerId);
  let sub: Stripe.Subscription;
  if (current) {
    const currentPlan = centerPlanOf(current);
    if (currentPlan !== plan) {
      throw new GiftError(
        `Ce centre a un abonnement ${currentPlan ? CENTER_PLAN_LABELS[currentPlan] : "en cours"} : offrez des mois de cette offre.`,
      );
    }
    sub = await stripe.subscriptions.update(current.id, {
      trial_end: addMonths(periodEnd(current), months),
      proration_behavior: "none",
    });
  } else {
    sub = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      default_tax_rates: [await vatTaxRateId()],
      trial_end: addMonths(Math.floor(Date.now() / 1000), months),
      trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
      payment_settings: { save_default_payment_method: "on_subscription" },
      metadata: { account_type: "center", center_id: centerId, plan_key: plan, cycle: "monthly", gift: "true" },
    });
  }
  await syncCenterSubscription(sub, centerId);
  return { label: `${months} mois ${CENTER_PLAN_LABELS[plan]}`, state: stateOf(sub, plan) };
}
