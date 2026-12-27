// Serveur uniquement (routes Stripe, webhook) : clé service role.
import type Stripe from "stripe";

import { creditScheduleOf } from "@/lib/billing/credit-schedule";
import { COMPANY_PLANS, isPaidCompanyPlanKey, type PaidCompanyPlanKey } from "@/lib/billing/plans";
import { allCompanyPriceIds, companyPlanFromPrice, resolvePrice } from "@/lib/billing/stripe-prices";
import { planLineOf } from "@/lib/stripe/invoice-lines";
import { INVOICE_LOCALES } from "@/lib/stripe/invoice-locale";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Abonnements des entreprises (companies.subscription_status).
 * La formule se déduit du PRIX de l'abonnement, comme pour les centres : les
 * métadonnées (plan_key) sont figées à la souscription et ne suivent pas un
 * changement d'offre fait depuis le portail Stripe.
 *
 * Crédits Last Minute mensuels de Premium (registre, migration 20270205090000 de
 * l'app) : `company_subscriptions` décrit l'abonnement retenu ; Premium mensuel →
 * 5 crédits à chaque facture payée ; annuel ou mois offerts → 5 crédits par mois
 * anniversaire (tâche horaire en base, plus le mois en cours dès la souscription).
 * La fin de Premium fait expirer les crédits mensuels en base (trigger).
 */

export type CompanyPlanKey = PaidCompanyPlanKey;

const PAID_PLANS: CompanyPlanKey[] = ["premium", "standard_plus"]; // ordre : la plus haute d'abord
const ACTIVE_STATES: Stripe.Subscription.Status[] = ["active", "trialing"];

export { companyPlanFromPrice };

/** Formule d'un abonnement : d'après son prix, sinon d'après ses métadonnées (anciens prix). */
export function companyPlanOf(sub: Stripe.Subscription): CompanyPlanKey | null {
  const fromPrice = companyPlanFromPrice(sub.items.data[0]?.price)?.plan;
  if (fromPrice) return fromPrice;
  return isPaidCompanyPlanKey(sub.metadata?.plan_key) ? sub.metadata.plan_key : null;
}

const customerIdOf = (c: string | Stripe.Customer | Stripe.DeletedCustomer | null) =>
  typeof c === "string" ? c : (c?.id ?? null);

/** Client Stripe de l'entreprise : celui enregistré s'il existe dans le mode courant, sinon un nouveau. */
export async function ensureCompanyCustomer(companyId: string): Promise<string | null> {
  const { data: company } = await supabaseAdmin
    .from("companies")
    .select("id, name, email, stripe_customer_id")
    .eq("id", companyId)
    .maybeSingle();
  if (!company) return null;

  // Un customer_id stocké avant un changement de clé Stripe (test → live) n'existe plus
  if (company.stripe_customer_id) {
    try {
      const existing = await stripe.customers.retrieve(company.stripe_customer_id);
      if (!existing.deleted) return existing.id;
    } catch {
      // recréé ci-dessous
    }
  }
  const customer = await stripe.customers.create({
    name: company.name ?? undefined,
    email: company.email ?? undefined,
    metadata: { company_id: companyId },
    preferred_locales: INVOICE_LOCALES,
  });
  await supabaseAdmin.from("companies").update({ stripe_customer_id: customer.id }).eq("id", companyId);
  return customer.id;
}

/**
 * Recalcule la formule d'une entreprise à partir de TOUS ses abonnements Stripe
 * en cours : annuler un ancien abonnement ne rétrograde pas une entreprise qui
 * en a souscrit un autre entre-temps. Aucun abonnement actif → « standard ».
 * Renvoie l'abonnement retenu (formule la plus haute), s'il y en a un.
 */
export async function syncCompanyPlan(sub: Stripe.Subscription, companyId: string) {
  const customerId = customerIdOf(sub.customer);
  let subs: Stripe.Subscription[] = [sub];
  if (customerId) {
    const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
    // L'événement reçu fait foi pour son propre abonnement (la liste peut être en retard)
    subs = [sub, ...data.filter((s) => s.id !== sub.id)];
  }
  const live = subs
    .filter((s) => ACTIVE_STATES.includes(s.status))
    .filter((s) => !s.metadata?.center_id && (!s.metadata?.company_id || s.metadata.company_id === companyId));
  const plan = PAID_PLANS.find((p) => live.some((s) => companyPlanOf(s) === p)) ?? "standard";
  const kept = live.find((s) => companyPlanOf(s) === plan) ?? null;

  const { error } = await supabaseAdmin.from("companies").update({ subscription_status: plan }).eq("id", companyId);
  if (error) console.error("[company-billing] mise à jour de la formule:", error);
  return kept;
}

/**
 * Événement d'abonnement entreprise (création, changement, fin, facture payée) :
 * relit l'abonnement chez Stripe (les événements peuvent arriver dans le désordre),
 * met à jour la formule et `company_subscriptions`, puis donne les crédits mensuels
 * du mois en cours d'un Premium annuel ou offert. `invoicePaid` : facture d'un
 * Premium mensuel payée → crédits de la période en cours.
 */
export async function syncCompanySubscription(
  subOrId: Stripe.Subscription | string,
  companyId: string,
  { invoicePaid = false }: { invoicePaid?: boolean } = {},
) {
  const id = typeof subOrId === "string" ? subOrId : subOrId.id;
  const sub = await stripe.subscriptions.retrieve(id);
  const kept = await syncCompanyPlan(sub, companyId);

  if (!kept) {
    // Plus aucun abonnement en cours : la ligne garde la trace de la fin
    await supabaseAdmin
      .from("company_subscriptions")
      .update({ status: sub.status, cancel_at_period_end: false, updated_at: new Date().toISOString() })
      .eq("company_id", companyId)
      .eq("stripe_subscription_id", sub.id);
    return;
  }

  const plan = companyPlanOf(kept);
  const cycle = companyPlanFromPrice(kept.items.data[0]?.price)?.cycle ?? "monthly";
  const schedule = creditScheduleOf(kept, cycle);
  const { error } = await supabaseAdmin.from("company_subscriptions").upsert({
    company_id: companyId,
    stripe_subscription_id: kept.id,
    plan: plan ?? "standard",
    status: kept.status,
    credit_mode: schedule.creditMode,
    anchor: schedule.anchor,
    current_period_start: schedule.currentPeriodStart,
    current_period_end: schedule.currentPeriodEnd,
    // Lus par l'app (écran Abonnement, résiliation) : migration 20270208090000 de l'app
    billing_cycle: cycle,
    cancel_at_period_end: Boolean(kept.cancel_at_period_end || kept.cancel_at),
    cancel_at: kept.cancel_at ? new Date(kept.cancel_at * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  });
  if (error) console.error("[company-billing] suivi de l'abonnement:", error);

  if (plan !== "premium") return;
  if (schedule.creditMode === "anniversary") {
    const { data: period } = await supabaseAdmin.rpc("premium_month_period", { p_anchor: schedule.anchor });
    const p = Array.isArray(period) ? period[0] : period;
    if (p?.period_start) await grantMonthly(companyId, p.period_start, p.period_end);
  } else if (invoicePaid && kept.id === sub.id && schedule.currentPeriodStart && schedule.currentPeriodEnd) {
    await grantMonthly(companyId, schedule.currentPeriodStart, schedule.currentPeriodEnd);
  }
}

/** 5 crédits pour la période (idempotent en base, reste de la période précédente expiré). */
async function grantMonthly(companyId: string, start: string, end: string) {
  const { error } = await supabaseAdmin.rpc("credit_grant_monthly_premium", {
    p_company: companyId,
    p_period_start: start,
    p_period_end: end,
  });
  if (error) console.error("[company-billing] crédits Premium du mois:", error);
}

/** Marqueur d'idempotence dans transactions.description (pas de colonne d'identifiant Stripe). */
export const stripeRef = (id: string) => `(Stripe ${id})`;

export async function alreadyRecorded(id: string) {
  const { count } = await supabaseAdmin
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .like("description", `%${stripeRef(id)}%`);
  return (count ?? 0) > 0;
}

/**
 * Paiements suivants d'un abonnement entreprise (renouvellement, changement
 * d'offre) : événement invoice.paid. Le premier paiement est journalisé à la
 * session Checkout (checkout.session.completed) : on l'ignore ici.
 */
export async function recordCompanyInvoice(invoice: Stripe.Invoice, companyId: string) {
  if (invoice.billing_reason === "subscription_create" || !invoice.amount_paid || !invoice.id) return;
  if (await alreadyRecorded(invoice.id)) return;

  const line = planLineOf(invoice);
  const match = companyPlanFromPrice(await resolvePrice(line?.pricing?.price_details?.price));
  const reason = invoice.billing_reason === "subscription_cycle" ? "renouvellement" : "changement d'offre";

  const { error } = await supabaseAdmin.from("transactions").insert({
    company_id: companyId,
    amount: invoice.amount_paid / 100,
    currency: invoice.currency.toUpperCase(),
    transaction_type: "subscription",
    credits_added: 0,
    credits_deducted: 0,
    description: `Abonnement ${match ? COMPANY_PLANS[match.plan].label : "entreprise"} (${reason}) ${stripeRef(invoice.id)}`,
    event_type: "subscription_payment",
    stripe_customer_id: customerIdOf(invoice.customer),
  });
  if (error) console.error("[company-billing] journal des paiements (facture):", error);
}

let portalConfigId: string | null = null;

/**
 * Configuration du portail client des entreprises : changement de formule limité
 * aux prix entreprises. Formule supérieure : immédiate, facturée au prorata ;
 * formule inférieure ou cycle plus court : à l'échéance. Créée au premier besoin,
 * retrouvée ensuite par ses métadonnées (nouvelle configuration si les prix changent).
 */
export async function companyPortalConfiguration(): Promise<string> {
  const priceIds = await allCompanyPriceIds();
  const signature = [...priceIds].sort().join(",");
  if (portalConfigId) return portalConfigId;
  portalConfigId = await portalConfiguration({
    account: "company",
    headline: "WeSafe — abonnement de votre entreprise",
    priceIds,
    signature,
  });
  return portalConfigId;
}

/** Configuration de portail (entreprises ou centres), retrouvée ou créée. */
export async function portalConfiguration({
  account,
  headline,
  priceIds,
  signature,
}: {
  account: "company" | "center";
  headline: string;
  priceIds: string[];
  signature: string;
}): Promise<string> {
  const rules = "v2"; // amont immédiat au prorata, aval à l'échéance
  for await (const c of stripe.billingPortal.configurations.list({ active: true, limit: 100 })) {
    if (c.metadata?.wesafe_account === account && c.metadata?.prices === signature && c.metadata?.rules === rules)
      return c.id;
  }

  // Un produit peut porter plusieurs prix : on regroupe par produit.
  const byProduct = new Map<string, string[]>();
  for (const id of priceIds) {
    const price = await stripe.prices.retrieve(id);
    const product = typeof price.product === "string" ? price.product : price.product.id;
    byProduct.set(product, [...(byProduct.get(product) ?? []), id]);
  }

  const config = await stripe.billingPortal.configurations.create({
    business_profile: { headline },
    metadata: { wesafe_account: account, prices: signature, rules },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "tax_id"] },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "always_invoice",
        schedule_at_period_end: {
          conditions: [{ type: "decreasing_item_amount" }, { type: "shortening_interval" }],
        },
        products: [...byProduct].map(([product, prices]) => ({ product, prices })),
      },
    },
  });
  return config.id;
}
