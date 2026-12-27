import { NextResponse } from "next/server";

import { isPaidCompanyPlanKey } from "@/lib/billing/plans";
import { companyPriceId } from "@/lib/billing/stripe-prices";
import { getAppUrl } from "@/lib/stripe/app-url";
import {
  appCheckoutUrls,
  billingDetails,
  checkoutError,
  checkoutPage,
  checkoutResponse,
  subscriptionTax,
} from "@/lib/stripe/checkout";
import { ensureCompanyCustomer } from "@/lib/stripe/company-billing";
import { stripe } from "@/lib/stripe/stripe";
import { forbidUnlessOwner, refuseDemoPayment } from "@/lib/supabase/request-auth";

/** Souscription d'une formule entreprise (prix HT + TVA 20 %). */
export async function POST(req: Request) {
  try {
    const { companyId, planKey, cycle = "monthly", elements, app } = await req.json();

    if (!companyId || !isPaidCompanyPlanKey(planKey) || (cycle !== "monthly" && cycle !== "yearly")) {
      return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
    }

    const denied = (await forbidUnlessOwner(req, companyId)) ?? refuseDemoPayment(companyId);
    if (denied) return denied;

    const customerId = await ensureCompanyCustomer(companyId);
    if (!customerId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });

    // Un seul abonnement par entreprise : le changement de formule passe par le portail
    const { data: subs } = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
    if (subs.some((s) => ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(s.status))) {
      return NextResponse.json(
        { error: "Vous avez déjà un abonnement : changez de formule depuis « Gérer mon abonnement »." },
        { status: 409 },
      );
    }

    const appUrl = getAppUrl(req);
    const metadata = { company_id: companyId, plan_key: planKey, cycle };
    const tax = await subscriptionTax();
    const { successUrl, cancelUrl } = appCheckoutUrls(appUrl, app, "abonnement", {
      successUrl: `${appUrl}/dashboard/billing?success=true&plan=${planKey}`,
      cancelUrl: `${appUrl}/dashboard/billing?cancelled=true`,
    });
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: await companyPriceId(planKey, cycle), quantity: 1 }],
      ...billingDetails,
      ...checkoutPage(elements, successUrl, cancelUrl),
      metadata,
      subscription_data: { ...tax.subscription_data, metadata },
    });

    return checkoutResponse(session, cancelUrl, { table: "companies", id: companyId });
  } catch (err) {
    return checkoutError("create-checkout-session", err);
  }
}
