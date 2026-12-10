// Serveur uniquement : abonnements Stripe des centres de formation.
import type Stripe from "stripe";

import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

export type CenterPlanKey = "center_plus" | "center_premium";
export type CenterCycle = "monthly" | "yearly";

/** Price IDs Stripe des offres centres (variables d'environnement). */
export const CENTER_PRICES: Record<CenterPlanKey, Record<CenterCycle, string>> = {
  center_plus: {
    monthly: process.env.STRIPE_PRICE_CENTER_PLUS_MONTHLY ?? "",
    yearly: process.env.STRIPE_PRICE_CENTER_PLUS_YEARLY ?? "",
  },
  center_premium: {
    monthly: process.env.STRIPE_PRICE_CENTER_PREMIUM_MONTHLY ?? "",
    yearly: process.env.STRIPE_PRICE_CENTER_PREMIUM_YEARLY ?? "",
  },
};

export const CENTER_PLAN_LABELS: Record<CenterPlanKey, string> = {
  center_plus: "Centre Plus",
  center_premium: "Centre Premium",
};

export const isCenterPlanKey = (key: unknown): key is CenterPlanKey =>
  key === "center_plus" || key === "center_premium";

/**
 * Offre et cycle correspondant à un prix Stripe. Se base sur le prix et non sur
 * les métadonnées : un changement d'offre depuis le portail ne les met pas à jour.
 */
export function centerPlanFromPrice(priceId: string | null | undefined) {
  if (!priceId) return null;
  for (const plan of Object.keys(CENTER_PRICES) as CenterPlanKey[]) {
    for (const cycle of Object.keys(CENTER_PRICES[plan]) as CenterCycle[]) {
      if (CENTER_PRICES[plan][cycle] === priceId) return { plan, cycle };
    }
  }
  return null;
}

const ACTIVE_STATES: Stripe.Subscription.Status[] = ["active", "trialing"];

/** Abonnements en cours d'un client (un centre n'en a qu'un à la fois). */
export async function liveSubscriptions(customerId: string) {
  const { data } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
  return data.filter((s) => ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(s.status));
}

/** Client Stripe enregistré pour le centre, s'il existe encore dans le mode Stripe courant. */
export async function storedCenterCustomer(centerId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("training_center_billing")
    .select("stripe_customer_id")
    .eq("center_id", centerId)
    .maybeSingle();
  if (error) throw new Error("Facturation des centres indisponible (migration non appliquée ?).");
  const customerId = data?.stripe_customer_id;
  if (!customerId) return null;
  try {
    const customer = await stripe.customers.retrieve(customerId);
    return customer.deleted ? null : customerId;
  } catch {
    // Client créé avec une autre clé Stripe (test → live)
    return null;
  }
}

/**
 * Reporte l'état d'un abonnement Stripe sur le centre : offre
 * (training_centers.subscription_status) et suivi (training_center_billing).
 * Ignore un ancien abonnement qui n'est plus celui du centre.
 */
export async function syncCenterSubscription(sub: Stripe.Subscription, centerId: string) {
  const { data: billing } = await supabaseAdmin
    .from("training_center_billing")
    .select("stripe_subscription_id")
    .eq("center_id", centerId)
    .maybeSingle();

  const current = billing?.stripe_subscription_id;
  if (current && current !== sub.id) {
    // Événement d'un abonnement remplacé : seul un nouvel abonnement actif prend la main.
    if (!ACTIVE_STATES.includes(sub.status)) return;
  }

  const item = sub.items.data[0];
  const match = centerPlanFromPrice(item?.price.id);
  const active = ACTIVE_STATES.includes(sub.status) && !!match;
  const ended = sub.status === "canceled" || sub.status === "incomplete_expired";

  const { error: statusError } = await supabaseAdmin
    .from("training_centers")
    .update({ subscription_status: active && match ? match.plan : "center_standard" })
    .eq("id", centerId);
  if (statusError) console.error("[center-billing] mise à jour de l'offre:", statusError);

  const { error: billingError } = await supabaseAdmin.from("training_center_billing").upsert({
    center_id: centerId,
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripe_subscription_id: ended ? null : sub.id,
    stripe_price_id: ended ? null : (item?.price.id ?? null),
    billing_cycle: ended ? null : (match?.cycle ?? null),
    subscription_state: sub.status,
    current_period_end:
      !ended && item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    cancel_at_period_end: !ended && sub.cancel_at_period_end,
    updated_at: new Date().toISOString(),
  });
  if (billingError) console.error("[center-billing] suivi de facturation:", billingError);
}

/** Paiement initial d'un abonnement centre (session Checkout terminée). */
export async function recordCenterCheckout(session: Stripe.Checkout.Session, centerId: string) {
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (subscriptionId) {
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    await syncCenterSubscription(sub, centerId);
  }

  const plan = isCenterPlanKey(session.metadata?.plan_key) ? session.metadata.plan_key : null;
  const cycle = session.metadata?.cycle === "yearly" ? "yearly" : "monthly";
  const { error } = await supabaseAdmin.from("training_center_transactions").upsert(
    {
      center_id: centerId,
      amount: (session.amount_total ?? 0) / 100,
      currency: (session.currency ?? "eur").toUpperCase(),
      plan,
      billing_cycle: cycle,
      description: `Abonnement ${plan ? CENTER_PLAN_LABELS[plan] : "centre"} (${cycle === "yearly" ? "annuel" : "mensuel"})`,
      stripe_customer_id: typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null),
      stripe_object_id: session.id,
    },
    { onConflict: "stripe_object_id", ignoreDuplicates: true },
  );
  if (error) console.error("[center-billing] journal des paiements:", error);
}

/**
 * Paiements suivants d'un abonnement centre (renouvellement, changement
 * d'offre) : événement invoice.paid. La première facture est déjà journalisée
 * par recordCenterCheckout (session Checkout) : on l'ignore ici.
 */
export async function recordCenterInvoice(invoice: Stripe.Invoice, centerId: string) {
  if (invoice.billing_reason === "subscription_create" || !invoice.amount_paid) return;

  const line = invoice.lines.data.find((l) => l.pricing?.price_details?.price) ?? invoice.lines.data[0];
  const priceRef = line?.pricing?.price_details?.price;
  const match = centerPlanFromPrice(typeof priceRef === "string" ? priceRef : priceRef?.id);
  const reason = invoice.billing_reason === "subscription_cycle" ? "renouvellement" : "changement d'offre";

  const { error } = await supabaseAdmin.from("training_center_transactions").upsert(
    {
      center_id: centerId,
      amount: invoice.amount_paid / 100,
      currency: invoice.currency.toUpperCase(),
      plan: match?.plan ?? null,
      billing_cycle: match?.cycle ?? null,
      description: `Abonnement ${match ? CENTER_PLAN_LABELS[match.plan] : "centre"} (${reason})`,
      stripe_customer_id: typeof invoice.customer === "string" ? invoice.customer : (invoice.customer?.id ?? null),
      stripe_object_id: invoice.id,
    },
    { onConflict: "stripe_object_id", ignoreDuplicates: true },
  );
  if (error) console.error("[center-billing] journal des paiements (facture):", error);
}

let portalConfigId: string | null = null;

/**
 * Configuration du portail client réservée aux centres : changement d'offre
 * limité aux 4 prix centres (une entreprise ne peut pas y passer, et
 * inversement). Créée au premier besoin, retrouvée ensuite par ses métadonnées.
 */
export async function centerPortalConfiguration(): Promise<string> {
  const priceIds = Object.values(CENTER_PRICES).flatMap((c) => Object.values(c));
  if (priceIds.some((p) => !p)) throw new Error("Price IDs des offres centres non configurés.");
  const signature = [...priceIds].sort().join(",");

  if (portalConfigId) return portalConfigId;

  const { data: configs } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const existing = configs.find((c) => c.metadata?.wesafe_account === "center" && c.metadata?.prices === signature);
  if (existing) {
    portalConfigId = existing.id;
    return existing.id;
  }

  // Un produit peut porter plusieurs prix : on regroupe par produit.
  const byProduct = new Map<string, string[]>();
  for (const id of priceIds) {
    const price = await stripe.prices.retrieve(id);
    const product = typeof price.product === "string" ? price.product : price.product.id;
    byProduct.set(product, [...(byProduct.get(product) ?? []), id]);
  }

  const config = await stripe.billingPortal.configurations.create({
    business_profile: { headline: "WeSafe — abonnement de votre centre de formation" },
    metadata: { wesafe_account: "center", prices: signature },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "tax_id"] },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: [...byProduct].map(([product, prices]) => ({ product, prices })),
      },
    },
  });
  portalConfigId = config.id;
  return config.id;
}
