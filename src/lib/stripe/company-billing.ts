// Serveur uniquement (webhook Stripe) : clé service role.
import type Stripe from "stripe";

import { type BillingCycle, PLANS, stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Abonnements des entreprises (companies.subscription_status).
 * La formule se déduit du PRIX de l'abonnement, comme pour les centres : les
 * métadonnées (plan_key) sont figées à la souscription et ne suivent pas un
 * changement d'offre fait depuis le portail Stripe.
 */

export type CompanyPlanKey = "standard_plus" | "premium";

const PAID_PLANS: CompanyPlanKey[] = ["premium", "standard_plus"]; // ordre : la plus haute d'abord
const ACTIVE_STATES: Stripe.Subscription.Status[] = ["active", "trialing"];

const PLAN_LABELS: Record<CompanyPlanKey, string> = { standard_plus: "Standard+", premium: "Premium" };

export function companyPlanFromPrice(priceId: string | null | undefined) {
  if (!priceId) return null;
  for (const plan of PAID_PLANS) {
    for (const cycle of ["monthly", "yearly"] as BillingCycle[]) {
      if (PLANS[plan].priceId[cycle] === priceId) return { plan, cycle };
    }
  }
  return null;
}

const isCompanyPlan = (v: unknown): v is CompanyPlanKey => v === "standard_plus" || v === "premium";

/** Formule d'un abonnement : d'après son prix, sinon d'après ses métadonnées (anciens prix). */
export function companyPlanOf(sub: Stripe.Subscription): CompanyPlanKey | null {
  const fromPrice = companyPlanFromPrice(sub.items.data[0]?.price?.id)?.plan;
  if (fromPrice) return fromPrice;
  return isCompanyPlan(sub.metadata?.plan_key) ? sub.metadata.plan_key : null;
}

const customerIdOf = (c: string | Stripe.Customer | Stripe.DeletedCustomer | null) =>
  typeof c === "string" ? c : (c?.id ?? null);

/**
 * Recalcule la formule d'une entreprise à partir de TOUS ses abonnements Stripe
 * en cours : annuler un ancien abonnement ne rétrograde pas une entreprise qui
 * en a souscrit un autre entre-temps. Aucun abonnement actif → « standard ».
 */
export async function syncCompanyPlan(sub: Stripe.Subscription, companyId: string) {
  const customerId = customerIdOf(sub.customer);
  let subs: Stripe.Subscription[] = [sub];
  if (customerId) {
    const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
    // L'événement reçu fait foi pour son propre abonnement (la liste peut être en retard)
    subs = [sub, ...data.filter((s) => s.id !== sub.id)];
  }
  const plans = subs
    .filter((s) => ACTIVE_STATES.includes(s.status))
    .filter((s) => !s.metadata?.center_id && (!s.metadata?.company_id || s.metadata.company_id === companyId))
    .map(companyPlanOf)
    .filter((p): p is CompanyPlanKey => !!p);
  const plan = PAID_PLANS.find((p) => plans.includes(p)) ?? "standard";

  const { error } = await supabaseAdmin.from("companies").update({ subscription_status: plan }).eq("id", companyId);
  if (error) console.error("[company-billing] mise à jour de la formule:", error);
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

  const line = invoice.lines.data.find((l) => l.pricing?.price_details?.price) ?? invoice.lines.data[0];
  const priceRef = line?.pricing?.price_details?.price;
  const match = companyPlanFromPrice(typeof priceRef === "string" ? priceRef : priceRef?.id);
  const reason = invoice.billing_reason === "subscription_cycle" ? "renouvellement" : "changement d'offre";

  const { error } = await supabaseAdmin.from("transactions").insert({
    company_id: companyId,
    amount: invoice.amount_paid / 100,
    currency: invoice.currency.toUpperCase(),
    transaction_type: "subscription",
    credits_added: 0,
    credits_deducted: 0,
    description: `Abonnement ${match ? PLAN_LABELS[match.plan] : "entreprise"} (${reason}) ${stripeRef(invoice.id)}`,
    event_type: "subscription_payment",
    stripe_customer_id: customerIdOf(invoice.customer),
  });
  if (error) console.error("[company-billing] journal des paiements (facture):", error);
}
