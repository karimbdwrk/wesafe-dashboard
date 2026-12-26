import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

import type Stripe from "stripe";

import { SPONSORSHIP, type SponsorshipKey } from "@/lib/billing/plans";
import { recordCenterCheckout, recordCenterInvoice, syncCenterSubscription } from "@/lib/stripe/center-billing";
import { recordCompanyInvoice, syncCompanySubscription } from "@/lib/stripe/company-billing";
import { handleChargeRefunded } from "@/lib/stripe/refunds";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

export async function POST(req: Request) {
  const body = await req.text();
  const signature = (await headers()).get("stripe-signature");

  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Signature manquante." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ error: "Signature invalide." }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;

      // Abonnement d'un centre de formation (route /api/stripe/center-checkout)
      const centerId = session.metadata?.center_id;
      if (centerId && session.mode === "subscription") {
        await recordCenterCheckout(session, centerId);
        break;
      }

      const companyId = session.metadata?.company_id;

      if (!companyId) break;

      const paymentType = session.metadata?.type;

      if (session.mode === "payment" && paymentType === "lastminute_credits") {
        const creditsToAdd = Number(session.metadata?.credits_amount ?? 0);
        if (creditsToAdd > 0) {
          // Lot « acheté » du registre (valable 12 mois), une seule fois par paiement
          const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null;
          const stripeRef = paymentIntentId ?? session.id;
          const { data: existing } = await supabaseAdmin
            .from("credit_grants")
            .select("id")
            .eq("stripe_ref", stripeRef)
            .maybeSingle();
          if (existing) break;
          const { error: grantError } = await supabaseAdmin.rpc("credit_grant_purchase", {
            p_company: companyId,
            p_quantity: creditsToAdd,
            p_stripe_ref: stripeRef,
          });
          if (grantError) {
            console.error("[webhook] attribution des crédits:", grantError);
            return NextResponse.json({ error: "Attribution des crédits impossible." }, { status: 500 });
          }
          const { error: txError } = await supabaseAdmin.from("transactions").insert({
            company_id: companyId,
            amount: (session.amount_total ?? 0) / 100,
            currency: "EUR",
            transaction_type: "credit_purchase",
            credits_added: creditsToAdd,
            credits_deducted: 0,
            description: `Achat pack ${creditsToAdd} crédits Last Minute${paymentIntentId ? ` (Stripe PI ID: ${paymentIntentId})` : ""}`,
            event_type: "payment_intent.succeeded",
            stripe_customer_id: idOf(session.customer),
          });
          if (txError) console.error("[webhook] transaction insert error:", txError);
        }
      } else if (session.mode === "payment" && paymentType === "lastminute_oneshot") {
        // 1 crédit acheté (6 € HT, valable 12 mois), consommé tout de suite pour cette offre
        const jobId = session.metadata?.job_id;
        const stripeRef = idOf(session.payment_intent) ?? session.id;
        const { data: existing } = await supabaseAdmin
          .from("credit_grants")
          .select("id")
          .eq("stripe_ref", stripeRef)
          .maybeSingle();
        if (jobId && !existing) {
          const { data: job } = await supabaseAdmin
            .from("jobs")
            .select("id, title, last_minute_charged")
            .eq("id", jobId)
            .eq("company_id", companyId)
            .maybeSingle();
          const { error: grantError } = await supabaseAdmin.rpc("credit_grant_purchase", {
            p_company: companyId,
            p_quantity: 1,
            p_stripe_ref: stripeRef,
          });
          if (grantError) {
            console.error("[webhook] crédit à l'unité:", grantError);
            return NextResponse.json({ error: "Attribution du crédit impossible." }, { status: 500 });
          }
          if (job && !job.last_minute_charged) {
            const { error: consumeError } = await supabaseAdmin.rpc("credit_consume", {
              p_company: companyId,
              p_job: jobId,
              p_title: job.title ?? "",
            });
            if (consumeError) console.error("[webhook] consommation du crédit:", consumeError);
            // Serveur : publication sans nouveau débit (last_minute_charged posé en base)
            await supabaseAdmin.from("jobs").update({ isLastMinute: true, status: "published" }).eq("id", jobId);
          }
          await supabaseAdmin.from("transactions").insert({
            company_id: companyId,
            amount: (session.amount_total ?? 0) / 100,
            currency: "EUR",
            transaction_type: "payment",
            credits_added: 0,
            credits_deducted: 0,
            description: `Crédit Last Minute à l'unité pour une offre (Stripe ${stripeRef})`,
            event_type: "last_minute_oneshot_payment",
            stripe_customer_id: idOf(session.customer),
          });
        }
      } else if (session.mode === "payment" && paymentType === "job_sponsorship") {
        const jobId = session.metadata?.job_id;
        const offer = SPONSORSHIP[session.metadata?.sponsorship_duration as SponsorshipKey];
        if (jobId && offer) {
          const d = new Date();
          d.setDate(d.getDate() + offer.days);
          await supabaseAdmin
            .from("jobs")
            .update({ sponsorship_date: d.toISOString().split("T")[0] })
            .eq("id", jobId);
          await supabaseAdmin.from("transactions").insert({
            company_id: companyId,
            amount: (session.amount_total ?? 0) / 100,
            currency: "EUR",
            transaction_type: "payment",
            credits_added: 0,
            credits_deducted: 0,
            description: `Sponsoring d'annonce (${offer.label})`,
            event_type: "sponsored_job_payment",
            stripe_customer_id: idOf(session.customer),
          });
        }
      } else if (session.mode === "subscription") {
        const planKey = session.metadata?.plan_key ?? null;
        const subscriptionId = idOf(session.subscription);
        if (subscriptionId) await syncCompanySubscription(subscriptionId, companyId);
        const planLabels: Record<string, string> = {
          premium: "Abonnement Premium",
          standard_plus: "Abonnement Standard+",
        };
        await supabaseAdmin.from("transactions").insert({
          company_id: companyId,
          amount: (session.amount_total ?? 0) / 100,
          currency: "EUR",
          transaction_type: "subscription",
          credits_added: 0,
          credits_deducted: 0,
          description: planLabels[planKey ?? ""] ?? "Abonnement Standard",
          event_type: "subscription_payment",
          stripe_customer_id: idOf(session.customer),
        });
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      if (sub.metadata?.center_id) {
        await syncCenterSubscription(sub, sub.metadata.center_id);
        break;
      }
      // Formule d'après le prix (un changement d'offre via le portail ne met pas à jour plan_key),
      // suivi de l'abonnement et crédits mensuels d'un Premium annuel ou offert
      const companyId = sub.metadata?.company_id;
      if (companyId) await syncCompanySubscription(sub, companyId);
      break;
    }

    case "invoice.paid": {
      // Renouvellements et changements d'offre (journal finance), centres et entreprises ;
      // facture d'un Premium mensuel payée → 5 crédits Last Minute pour la période.
      const invoice = event.data.object as Stripe.Invoice;
      const details = invoice.parent?.subscription_details;
      const metadata = details?.metadata;
      if (metadata?.center_id) await recordCenterInvoice(invoice, metadata.center_id);
      else if (metadata?.company_id) {
        await recordCompanyInvoice(invoice, metadata.company_id);
        const subscriptionId = idOf(details?.subscription);
        if (subscriptionId) await syncCompanySubscription(subscriptionId, metadata.company_id, { invoicePaid: true });
      }
      break;
    }

    case "charge.refunded": {
      // Remboursement fait depuis Stripe : ligne négative dans Finance, achat ponctuel retiré
      await handleChargeRefunded(event.data.object as Stripe.Charge);
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
