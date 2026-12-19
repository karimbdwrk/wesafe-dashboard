import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

import type Stripe from "stripe";

import { recordCenterCheckout, recordCenterInvoice, syncCenterSubscription } from "@/lib/stripe/center-billing";
import { recordCompanyInvoice, syncCompanyPlan } from "@/lib/stripe/company-billing";
import { handleChargeRefunded } from "@/lib/stripe/refunds";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

// Formule à la souscription (session Checkout). Les changements suivants passent
// par syncCompanyPlan, qui lit le prix de l'abonnement.
function resolveSubscriptionStatus(stripeStatus: Stripe.Subscription["status"], planKey: string | null): string {
  if (stripeStatus !== "active" && stripeStatus !== "trialing") return "standard";
  if (planKey === "premium") return "premium";
  if (planKey === "standard_plus") return "standard_plus";
  return "standard";
}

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
        console.log("[webhook] lastminute_credits — companyId:", companyId, "creditsToAdd:", creditsToAdd);
        if (creditsToAdd > 0) {
          const { data: company, error: companyError } = await supabaseAdmin
            .from("companies")
            .select("last_minute_credits")
            .eq("id", companyId)
            .single();
          if (companyError) console.error("[webhook] company fetch error:", companyError);
          const current = company?.last_minute_credits ?? 0;
          const { error: updateError } = await supabaseAdmin
            .from("companies")
            .update({ last_minute_credits: current + creditsToAdd })
            .eq("id", companyId);
          if (updateError) console.error("[webhook] company update error:", updateError);
          else console.log("[webhook] credits updated:", current, "→", current + creditsToAdd);
          const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null;
          const { error: txError } = await supabaseAdmin.from("transactions").insert({
            company_id: companyId,
            amount: (session.amount_total ?? 0) / 100,
            currency: "EUR",
            transaction_type: "credit_purchase",
            credits_added: creditsToAdd,
            credits_deducted: 0,
            description: `Achat pack ${creditsToAdd} crédits Last Minute${paymentIntentId ? ` (Stripe PI ID: ${paymentIntentId})` : ""}`,
            event_type: "payment_intent.succeeded",
            stripe_customer_id: session.customer as string | null,
          });
          if (txError) console.error("[webhook] transaction insert error:", txError);
          else console.log("[webhook] transaction inserted OK");
        }
      } else if (session.mode === "payment" && paymentType === "lastminute_oneshot") {
        const jobId = session.metadata?.job_id;
        if (jobId) {
          await supabaseAdmin.from("jobs").update({ isLastMinute: true, status: "published" }).eq("id", jobId);
          await supabaseAdmin.from("transactions").insert({
            company_id: companyId,
            amount: 5.0,
            currency: "EUR",
            transaction_type: "payment",
            credits_added: 0,
            credits_deducted: 0,
            description: "Paiement one-shot Last Minute (5€)",
            event_type: "last_minute_oneshot_payment",
            stripe_customer_id: session.customer as string | null,
          });
        }
      } else if (session.mode === "payment" && paymentType === "job_sponsorship") {
        const jobId = session.metadata?.job_id;
        const duration = session.metadata?.sponsorship_duration;
        if (jobId && duration) {
          const d = new Date();
          if (duration === "1w") d.setDate(d.getDate() + 7);
          else if (duration === "2w") d.setDate(d.getDate() + 14);
          else if (duration === "1m") d.setMonth(d.getMonth() + 1);
          await supabaseAdmin
            .from("jobs")
            .update({ sponsorship_date: d.toISOString().split("T")[0] })
            .eq("id", jobId);
          const amountMap: Record<string, number> = { "1w": 9.99, "2w": 17.99, "1m": 29.99 };
          await supabaseAdmin.from("transactions").insert({
            company_id: companyId,
            amount: amountMap[duration] ?? 0,
            currency: "EUR",
            transaction_type: "payment",
            credits_added: 0,
            credits_deducted: 0,
            description: `Sponsoring d'annonce (${duration === "1w" ? "1 semaine" : duration === "2w" ? "2 semaines" : "1 mois"})`,
            event_type: "sponsored_job_payment",
            stripe_customer_id: session.customer as string | null,
          });
        }
      } else {
        const planKey = session.metadata?.plan_key ?? null;
        await supabaseAdmin
          .from("companies")
          .update({ subscription_status: resolveSubscriptionStatus("active", planKey) })
          .eq("id", companyId);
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
          stripe_customer_id: session.customer as string | null,
        });
      }
      break;
    }

    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      if (sub.metadata?.center_id) {
        await syncCenterSubscription(sub, sub.metadata.center_id);
        break;
      }
      // Formule d'après le prix (un changement d'offre via le portail ne met pas à jour plan_key)
      const companyId = sub.metadata?.company_id;
      if (companyId) await syncCompanyPlan(sub, companyId);
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      if (sub.metadata?.center_id) {
        await syncCenterSubscription(sub, sub.metadata.center_id);
        break;
      }
      // Retour en « standard », sauf si l'entreprise a un autre abonnement en cours
      const companyId = sub.metadata?.company_id;
      if (companyId) await syncCompanyPlan(sub, companyId);
      break;
    }

    case "invoice.paid": {
      // Renouvellements et changements d'offre (journal finance), centres et entreprises.
      const invoice = event.data.object as Stripe.Invoice;
      const metadata = invoice.parent?.subscription_details?.metadata;
      if (metadata?.center_id) await recordCenterInvoice(invoice, metadata.center_id);
      else if (metadata?.company_id) await recordCompanyInvoice(invoice, metadata.company_id);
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
