// Serveur uniquement : changement d'offre d'un abonnement en cours, depuis le site.
// Mêmes règles que le portail Stripe (`portalConfiguration`, rules v2) :
// - montée (prix plus élevé, ou passage mensuel → annuel) : immédiate, facturée au prorata
//   sur la carte enregistrée (3-D Secure géré par le site) ;
// - baisse ou passage annuel → mensuel : programmée à l'échéance (planning d'abonnement Stripe).
import type Stripe from "stripe";

import {
  type BillingCycle,
  isPaidCenterPlanKey,
  isPaidCompanyPlanKey,
  type PaidCenterPlanKey,
  type PaidCompanyPlanKey,
} from "@/lib/billing/plans";
import {
  centerPlanFromPrice,
  centerPriceId,
  companyPlanFromPrice,
  companyPriceId,
  vatTaxRateId,
} from "@/lib/billing/stripe-prices";
import { liveSubscriptions, storedCenterCustomer, syncCenterSubscription } from "@/lib/stripe/center-billing";
import { syncCompanySubscription } from "@/lib/stripe/company-billing";
import { frenchInvoices } from "@/lib/stripe/invoice-locale";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

export type AccountKind = "company" | "center";
type PlanRef = { plan: string; cycle: BillingCycle };

/** Refus lisible par l'utilisateur (renvoyé tel quel par la route). */
export class PlanChangeError extends Error {
  constructor(
    message: string,
    readonly status = 409,
    readonly portal = false,
  ) {
    super(message);
  }
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

const planFromPrice = (account: AccountKind, price: Stripe.Price | undefined): PlanRef | null =>
  (account === "center" ? centerPlanFromPrice(price) : companyPlanFromPrice(price)) ?? null;

async function targetPriceId(account: AccountKind, plan: string, cycle: BillingCycle) {
  if (cycle !== "monthly" && cycle !== "yearly") throw new PlanChangeError("Périodicité inconnue.", 400);
  if (account === "center") {
    if (!isPaidCenterPlanKey(plan)) throw new PlanChangeError("Offre inconnue.", 400);
    return centerPriceId(plan as PaidCenterPlanKey, cycle);
  }
  if (!isPaidCompanyPlanKey(plan)) throw new PlanChangeError("Offre inconnue.", 400);
  return companyPriceId(plan as PaidCompanyPlanKey, cycle);
}

async function customerOf(account: AccountKind, accountId: string): Promise<string | null> {
  if (account === "center") return storedCenterCustomer(accountId);
  const { data } = await supabaseAdmin.from("companies").select("stripe_customer_id").eq("id", accountId).maybeSingle();
  if (!data?.stripe_customer_id) return null;
  try {
    const customer = await stripe.customers.retrieve(data.stripe_customer_id);
    return customer.deleted ? null : customer.id;
  } catch {
    return null; // client créé avec une autre clé Stripe (test → live)
  }
}

type Current = {
  sub: Stripe.Subscription;
  item: Stripe.SubscriptionItem;
  current: PlanRef;
  customerId: string;
};

/** Abonnement en cours de l'entreprise ou du centre, prêt à changer d'offre. */
async function currentSubscription(account: AccountKind, accountId: string): Promise<Current> {
  const customerId = await customerOf(account, accountId);
  if (!customerId) throw new PlanChangeError("Aucun abonnement en cours.", 404);

  const subs = (await liveSubscriptions(customerId)).filter((s) =>
    account === "center"
      ? !s.metadata?.company_id || s.metadata?.center_id === accountId
      : !s.metadata?.center_id && (!s.metadata?.company_id || s.metadata.company_id === accountId),
  );
  const sub = subs.find((s) => planFromPrice(account, s.items.data[0]?.price));
  if (!sub) throw new PlanChangeError("Aucun abonnement en cours.", 404);
  const item = sub.items.data[0];
  const current = planFromPrice(account, item.price) as PlanRef;

  if (sub.status === "trialing") {
    throw new PlanChangeError(
      "Votre abonnement est en période offerte : le changement d'offre se fait depuis « Gérer mon abonnement ».",
      409,
      true,
    );
  }
  if (sub.status !== "active") {
    throw new PlanChangeError(
      "Un paiement de votre abonnement est en attente : régularisez-le depuis « Gérer mon abonnement ».",
      409,
      true,
    );
  }
  if (sub.cancel_at_period_end || sub.cancel_at) {
    throw new PlanChangeError(
      "Votre abonnement est résilié à l'échéance : réactivez-le depuis « Gérer mon abonnement » avant de changer d'offre.",
      409,
      true,
    );
  }
  return { sub, item, current, customerId };
}

/** Prochaine phase d'un planning (changement programmé), s'il y en a une. */
async function scheduledChange(account: AccountKind, sub: Stripe.Subscription) {
  const scheduleId = idOf(sub.schedule);
  if (!scheduleId) return null;
  const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId, { expand: ["phases.items.price"] });
  if (schedule.status !== "active" && schedule.status !== "not_started") return null;
  const now = Math.floor(Date.now() / 1000);
  const next = schedule.phases.find((p) => p.start_date > now);
  const price = next?.items[0]?.price;
  const target = typeof price === "object" && price && !("deleted" in price) ? planFromPrice(account, price) : null;
  if (!next || !target) return null;
  return { scheduleId, ...target, date: next.start_date };
}

/** Montée immédiate, ou baisse / passage annuel → mensuel à l'échéance (comme le portail). */
function isScheduled(from: Stripe.Price, to: Stripe.Price) {
  const rank = (p: Stripe.Price) => (p.recurring?.interval === "year" ? 2 : 1);
  if (rank(to) < rank(from)) return true; // shortening_interval
  // decreasing_item_amount, à périodicité égale (sinon un annuel paraît toujours « plus cher »)
  return rank(to) === rank(from) && (to.unit_amount ?? 0) < (from.unit_amount ?? 0);
}

const addInterval = (from: number, interval: string | undefined) => {
  const d = new Date(from * 1000);
  if (interval === "year") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return Math.floor(d.getTime() / 1000);
};

async function vatPercent() {
  const rate = await stripe.taxRates.retrieve(await vatTaxRateId());
  return rate.percentage ?? 0;
}

async function savedCard(sub: Stripe.Subscription, customerId: string) {
  let pmId = idOf(sub.default_payment_method);
  if (!pmId) {
    const customer = await stripe.customers.retrieve(customerId);
    if (!customer.deleted) pmId = idOf(customer.invoice_settings?.default_payment_method);
  }
  if (!pmId) return null;
  const pm = await stripe.paymentMethods.retrieve(pmId);
  return pm.card ? { brand: pm.card.brand, last4: pm.card.last4 } : { brand: pm.type, last4: null };
}

/** État de l'abonnement : offre actuelle, échéance, changement programmé. */
export async function planStatus(account: AccountKind, accountId: string) {
  const customerId = await customerOf(account, accountId);
  if (!customerId) return { subscription: null };
  const subs = await liveSubscriptions(customerId);
  const sub = subs.find((s) => planFromPrice(account, s.items.data[0]?.price));
  if (!sub) return { subscription: null };
  const item = sub.items.data[0];
  return {
    subscription: {
      ...(planFromPrice(account, item.price) as PlanRef),
      status: sub.status,
      periodEnd: item.current_period_end,
      cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end || sub.cancel_at),
      scheduled: await scheduledChange(account, sub),
    },
  };
}

/** Aperçu du changement : montant dû aujourd'hui, prochain prélèvement, carte utilisée. */
export async function previewPlanChange(account: AccountKind, accountId: string, plan: string, cycle: BillingCycle) {
  const { sub, item, current, customerId } = await currentSubscription(account, accountId);
  const targetId = await targetPriceId(account, plan, cycle);
  if (item.price.id === targetId) throw new PlanChangeError("C'est déjà votre offre actuelle.");
  const target = await stripe.prices.retrieve(targetId);
  const percent = await vatPercent();
  const renewalAmount = Math.round((target.unit_amount ?? 0) * (1 + percent / 100));
  const card = await savedCard(sub, customerId);

  if (isScheduled(item.price, target)) {
    return {
      mode: "later" as const,
      current,
      target: { plan, cycle },
      dueNow: 0,
      renewalAmount,
      renewalDate: item.current_period_end,
      card,
      prorationDate: null,
    };
  }

  const prorationDate = Math.floor(Date.now() / 1000);
  const preview = await stripe.invoices.createPreview({
    customer: customerId,
    subscription: sub.id,
    subscription_details: {
      items: [{ id: item.id, price: targetId }],
      proration_behavior: "always_invoice",
      proration_date: prorationDate,
    },
  });
  const intervalChanges = item.price.recurring?.interval !== target.recurring?.interval;
  return {
    mode: "now" as const,
    current,
    target: { plan, cycle },
    dueNow: preview.amount_due,
    renewalAmount,
    renewalDate: intervalChanges ? addInterval(prorationDate, target.recurring?.interval) : item.current_period_end,
    card,
    prorationDate,
  };
}

async function syncAccount(account: AccountKind, accountId: string, subId: string) {
  if (account === "center") await syncCenterSubscription(await stripe.subscriptions.retrieve(subId), accountId);
  else await syncCompanySubscription(subId, accountId);
}

/** Planning en place (changement programmé) retiré : l'abonnement garde son offre actuelle. */
async function releaseSchedule(sub: Stripe.Subscription) {
  const scheduleId = idOf(sub.schedule);
  if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);
}

const DECLINES: Record<string, string> = {
  insufficient_funds: "Fonds insuffisants sur la carte enregistrée.",
  expired_card: "La carte enregistrée a expiré.",
  incorrect_cvc: "Le code de sécurité de la carte est incorrect.",
  processing_error: "Erreur lors du traitement de la carte. Réessayez dans quelques instants.",
  authentication_required: "Votre banque demande une authentification : réessayez.",
};

/** Message du refus en français (Stripe répond en anglais côté serveur). */
function declineMessage(error: Stripe.PaymentIntent.LastPaymentError | null | undefined) {
  const code = error?.decline_code ?? error?.code ?? "";
  return `${DECLINES[code] ?? "La carte enregistrée a été refusée."} Votre offre n'a pas changé : mettez à jour votre carte depuis « Gérer mon abonnement » si besoin.`;
}

/** Paiement de la facture de changement : réussi, à authentifier (3-D Secure) ou refusé. */
async function invoiceOutcome(invoiceId: string) {
  const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ["confirmation_secret", "payments"] });
  if (invoice.status === "paid" || invoice.amount_due === 0) return { state: "paid" as const, invoice };
  const piId = idOf(invoice.payments?.data[0]?.payment?.payment_intent);
  const pi = piId ? await stripe.paymentIntents.retrieve(piId) : null;
  if (pi?.status === "requires_action" && invoice.confirmation_secret?.client_secret) {
    return { state: "action" as const, invoice, clientSecret: invoice.confirmation_secret.client_secret };
  }
  if (pi?.status === "processing") return { state: "processing" as const, invoice };
  return {
    state: "failed" as const,
    invoice,
    message: declineMessage(pi?.last_payment_error),
  };
}

/** Facture de changement impayée annulée : le changement en attente n'est pas appliqué. */
async function abandonInvoice(invoice: Stripe.Invoice) {
  if (invoice.status === "open" && invoice.id) await stripe.invoices.voidInvoice(invoice.id).catch(() => null);
}

/**
 * Applique le changement. Immédiat : facture au prorata payée tout de suite sur la carte
 * enregistrée (`pending_if_incomplete` : sans paiement, l'offre ne change pas).
 * Programmé : planning Stripe, offre actuelle jusqu'à l'échéance puis la nouvelle.
 */
export async function confirmPlanChange(
  account: AccountKind,
  accountId: string,
  plan: string,
  cycle: BillingCycle,
  prorationDate?: number | null,
) {
  const { sub, item, customerId } = await currentSubscription(account, accountId);
  const targetId = await targetPriceId(account, plan, cycle);
  if (item.price.id === targetId) throw new PlanChangeError("C'est déjà votre offre actuelle.");
  const target = await stripe.prices.retrieve(targetId);
  await frenchInvoices(customerId);

  if (isScheduled(item.price, target)) {
    const vat = await vatTaxRateId();
    const scheduleId =
      idOf(sub.schedule) ?? (await stripe.subscriptionSchedules.create({ from_subscription: sub.id })).id;
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
    const now = Math.floor(Date.now() / 1000);
    const phase = schedule.phases.find((p) => p.start_date <= now && p.end_date > now) ?? schedule.phases[0];
    await stripe.subscriptionSchedules.update(scheduleId, {
      end_behavior: "release",
      proration_behavior: "none",
      phases: [
        {
          items: [{ price: item.price.id, quantity: 1 }],
          start_date: phase.start_date,
          end_date: item.current_period_end,
          default_tax_rates: [vat],
          proration_behavior: "none",
        },
        {
          items: [{ price: targetId, quantity: 1 }],
          duration: { interval: target.recurring?.interval === "year" ? "year" : "month", interval_count: 1 },
          default_tax_rates: [vat],
          proration_behavior: "none",
        },
      ],
    });
    return { state: "scheduled" as const, date: item.current_period_end };
  }

  if (!(await savedCard(sub, customerId))) {
    throw new PlanChangeError(
      "Aucune carte enregistrée : ajoutez-en une depuis « Gérer mon abonnement », puis réessayez.",
      409,
      true,
    );
  }

  await releaseSchedule(sub);
  const now = Math.floor(Date.now() / 1000);
  // Montant annoncé dans l'aperçu : même date de prorata si l'aperçu est récent
  const date = prorationDate && prorationDate <= now && now - prorationDate < 30 * 60 ? prorationDate : now;
  const updated = await stripe.subscriptions.update(sub.id, {
    items: [{ id: item.id, price: targetId }],
    proration_behavior: "always_invoice",
    proration_date: date,
    payment_behavior: "pending_if_incomplete",
  });

  const invoiceId = idOf(updated.latest_invoice);
  const outcome = invoiceId ? await invoiceOutcome(invoiceId) : null;
  if (!outcome || outcome.state === "paid") {
    await syncAccount(account, accountId, sub.id);
    return { state: "done" as const };
  }
  if (outcome.state === "action") return { state: "action" as const, clientSecret: outcome.clientSecret, invoiceId };
  if (outcome.state === "processing") return { state: "processing" as const };
  await abandonInvoice(outcome.invoice);
  throw new PlanChangeError(outcome.message, 402);
}

/** Après l'authentification 3-D Secure : changement appliqué, ou facture annulée. */
export async function settlePlanChange(account: AccountKind, accountId: string, invoiceId: string) {
  const customerId = await customerOf(account, accountId);
  const invoice = await stripe.invoices.retrieve(invoiceId).catch(() => null);
  if (!invoice || !customerId || idOf(invoice.customer) !== customerId) {
    throw new PlanChangeError("Facture introuvable.", 404);
  }
  const outcome = await invoiceOutcome(invoiceId);
  const subId = idOf(invoice.parent?.subscription_details?.subscription);
  if (outcome.state === "paid") {
    if (subId) await syncAccount(account, accountId, subId);
    return { state: "done" as const };
  }
  if (outcome.state === "processing") return { state: "processing" as const };
  await abandonInvoice(outcome.invoice);
  throw new PlanChangeError(
    outcome.state === "failed" ? outcome.message : "Authentification non aboutie : votre offre n'a pas changé.",
    402,
  );
}

/** Annule le changement programmé : l'abonnement continue sur l'offre actuelle. */
export async function cancelScheduledChange(account: AccountKind, accountId: string) {
  const { sub } = await currentSubscription(account, accountId);
  await releaseSchedule(sub);
  return { state: "cancelled" as const };
}
