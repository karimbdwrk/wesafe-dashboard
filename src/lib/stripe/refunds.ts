// Serveur uniquement (webhook Stripe) : clé service role.
import type Stripe from "stripe";

import { alreadyRecorded, stripeRef } from "@/lib/stripe/company-billing";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Remboursements faits depuis le tableau de bord Stripe (événement charge.refunded).
 *
 *   • Finance : chaque remboursement ajoute une ligne de montant négatif, de la
 *     même catégorie que l'achat (transactions pour les entreprises,
 *     training_center_transactions pour les centres). Une seule fois par
 *     remboursement Stripe, même si l'événement est renvoyé.
 *   • Achat ponctuel remboursé en totalité : ce qu'il avait apporté est retiré
 *     (crédits du pack, Last Minute de l'offre, sponsoring).
 *   • Abonnement : un remboursement ne change pas la formule. Pour couper
 *     l'accès, annuler l'abonnement dans Stripe (customer.subscription.deleted).
 */

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

type Purchase = {
  kind: "credits" | "lastminute" | "sponsorship" | "subscription";
  companyId: string | null;
  centerId: string | null;
  metadata: Stripe.Metadata;
  /** Références Stripe possibles du lot de crédits acheté (paiement, puis session Checkout). */
  stripeRefs: string[];
};

/** Ce qui a été payé par ce paiement : session Checkout d'origine, sinon le client Stripe. */
async function findPurchase(charge: Stripe.Charge): Promise<Purchase | null> {
  const paymentIntent = idOf(charge.payment_intent);
  const customer = idOf(charge.customer);

  let metadata: Stripe.Metadata = {};
  let mode: string | null = null;
  const stripeRefs: string[] = paymentIntent ? [paymentIntent] : [];
  if (paymentIntent) {
    const { data } = await stripe.checkout.sessions.list({ payment_intent: paymentIntent, limit: 1 });
    if (data[0]) {
      metadata = data[0].metadata ?? {};
      mode = data[0].mode;
      stripeRefs.push(data[0].id);
    }
  }

  let companyId = metadata.company_id ?? null;
  let centerId = metadata.center_id ?? null;
  // Renouvellement d'abonnement : pas de session Checkout, on retrouve le compte par son client Stripe
  if (!companyId && !centerId && customer) {
    const [{ data: center }, { data: company }] = await Promise.all([
      supabaseAdmin
        .from("training_center_billing")
        .select("center_id")
        .eq("stripe_customer_id", customer)
        .maybeSingle(),
      supabaseAdmin.from("companies").select("id").eq("stripe_customer_id", customer).maybeSingle(),
    ]);
    centerId = center?.center_id ?? null;
    companyId = centerId ? null : (company?.id ?? null);
  }
  if (!companyId && !centerId) return null;

  const kind =
    mode === "payment" && metadata.type === "lastminute_credits"
      ? "credits"
      : mode === "payment" && metadata.type === "lastminute_oneshot"
        ? "lastminute"
        : mode === "payment" && metadata.type === "job_sponsorship"
          ? "sponsorship"
          : "subscription";
  return { kind, companyId, centerId, metadata, stripeRefs };
}

// Même catégorie Finance que l'achat d'origine (voir revenueCategory dans finance/_components/revenue.js)
const COMPANY_ROW: Record<Purchase["kind"], { transaction_type: string; event_type: string; label: string }> = {
  credits: { transaction_type: "credit_purchase", event_type: "refund", label: "pack de crédits Last Minute" },
  lastminute: {
    transaction_type: "payment",
    event_type: "last_minute_oneshot_payment",
    label: "Last Minute à l'unité",
  },
  sponsorship: { transaction_type: "payment", event_type: "sponsored_job_payment", label: "sponsoring d'annonce" },
  subscription: { transaction_type: "subscription", event_type: "refund", label: "abonnement" },
};

/** Ligne négative dans Finance. Renvoie false si ce remboursement était déjà journalisé. */
async function recordRefund(refund: Stripe.Refund, charge: Stripe.Charge, purchase: Purchase, full: boolean) {
  const amount = -refund.amount / 100;
  const currency = refund.currency.toUpperCase();
  const customer = idOf(charge.customer);

  if (purchase.centerId) {
    const { data, error } = await supabaseAdmin
      .from("training_center_transactions")
      .upsert(
        {
          center_id: purchase.centerId,
          amount,
          currency,
          description: `Remboursement${full ? "" : " partiel"} de l'abonnement centre`,
          stripe_customer_id: customer,
          stripe_object_id: refund.id,
        },
        { onConflict: "stripe_object_id", ignoreDuplicates: true },
      )
      .select("id");
    if (error) console.error("[refunds] journal centre:", error);
    return !error && (data?.length ?? 0) > 0;
  }

  if (await alreadyRecorded(refund.id)) return false;
  const row = COMPANY_ROW[purchase.kind];
  const credits = purchase.kind === "credits" && full ? Number(purchase.metadata.credits_amount ?? 0) : 0;
  const { error } = await supabaseAdmin.from("transactions").insert({
    company_id: purchase.companyId,
    amount,
    currency,
    transaction_type: row.transaction_type,
    credits_added: -credits,
    credits_deducted: 0,
    description: `Remboursement${full ? "" : " partiel"} : ${row.label} ${stripeRef(refund.id)}`,
    event_type: row.event_type,
    stripe_customer_id: customer,
  });
  if (error) console.error("[refunds] journal entreprise:", error);
  return !error;
}

/** Achat ponctuel remboursé en totalité : on retire ce qu'il avait apporté. */
async function revokePurchase(purchase: Purchase) {
  const { companyId, metadata } = purchase;
  if (!companyId) return;

  if (purchase.kind === "credits") {
    // Le reste du lot acheté est retiré (les crédits déjà utilisés ne sont pas repris)
    for (const ref of purchase.stripeRefs) {
      const { data, error } = await supabaseAdmin.rpc("credit_refund_purchase", { p_stripe_ref: ref });
      if (error) console.error("[refunds] retrait des crédits:", error);
      else if (data) break;
    }
  } else if (purchase.kind === "lastminute" && metadata.job_id) {
    const { error } = await supabaseAdmin
      .from("jobs")
      .update({ isLastMinute: false })
      .eq("id", metadata.job_id)
      .eq("company_id", companyId);
    if (error) console.error("[refunds] retrait du Last Minute:", error);
  } else if (purchase.kind === "sponsorship" && metadata.job_id) {
    const { error } = await supabaseAdmin
      .from("jobs")
      .update({ sponsorship_date: null })
      .eq("id", metadata.job_id)
      .eq("company_id", companyId);
    if (error) console.error("[refunds] retrait du sponsoring:", error);
  }
}

export async function handleChargeRefunded(charge: Stripe.Charge) {
  const purchase = await findPurchase(charge);
  if (!purchase) {
    console.warn("[refunds] paiement sans compte WeSafe associé:", charge.id);
    return;
  }

  const { data } = await stripe.refunds.list({ charge: charge.id, limit: 100 });
  const refunds = data
    .filter((r) => r.status === "succeeded" || r.status === "pending")
    .sort((a, b) => a.created - b.created);

  // Remboursements partiels successifs : seul celui qui atteint le total retire l'achat
  let refunded = 0;
  for (const refund of refunds) {
    refunded += refund.amount;
    const full = refunded >= charge.amount;
    const isNew = await recordRefund(refund, charge, purchase, full);
    if (isNew && full && purchase.kind !== "subscription") await revokePurchase(purchase);
  }
}
