import { NextResponse } from "next/server";

import { centerPriceId } from "@/lib/billing/stripe-prices";
import { getAppUrl } from "@/lib/stripe/app-url";
import { isCenterPlanKey, liveSubscriptions, storedCenterCustomer } from "@/lib/stripe/center-billing";
import {
  appCheckoutUrls,
  billingDetails,
  checkoutError,
  checkoutPage,
  checkoutResponse,
  subscriptionTax,
} from "@/lib/stripe/checkout";
import { INVOICE_LOCALES } from "@/lib/stripe/invoice-locale";
import { stripe } from "@/lib/stripe/stripe";
import { forbidUnlessOwner, refuseDemoPayment } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/** Session Checkout d'un abonnement centre (center_plus | center_premium). */
export async function POST(req: Request) {
  try {
    const { centerId, planKey, cycle = "monthly", elements, app } = await req.json();

    if (!centerId || !isCenterPlanKey(planKey) || (cycle !== "monthly" && cycle !== "yearly")) {
      return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
    }

    const denied = (await forbidUnlessOwner(req, centerId)) ?? refuseDemoPayment(centerId);
    if (denied) return denied;

    const priceId = await centerPriceId(planKey, cycle);

    const { data: center, error } = await supabaseAdmin
      .from("training_centers")
      .select("id, name, email")
      .eq("id", centerId)
      .maybeSingle();
    if (error || !center) {
      return NextResponse.json({ error: "Centre de formation introuvable." }, { status: 404 });
    }

    let customerId = await storedCenterCustomer(centerId);

    // Un seul abonnement par centre : le changement d'offre passe par le portail.
    if (customerId && (await liveSubscriptions(customerId)).length > 0) {
      return NextResponse.json(
        { error: "Vous avez déjà un abonnement : changez d'offre depuis « Gérer mon abonnement »." },
        { status: 409 },
      );
    }

    if (!customerId) {
      const customer = await stripe.customers.create({
        name: center.name ?? undefined,
        email: center.email ?? undefined,
        metadata: { center_id: centerId, account_type: "center" },
        preferred_locales: INVOICE_LOCALES,
      });
      customerId = customer.id;
      const { error: billingError } = await supabaseAdmin
        .from("training_center_billing")
        .upsert({ center_id: centerId, stripe_customer_id: customerId, updated_at: new Date().toISOString() });
      if (billingError) throw new Error("Impossible d'enregistrer le client Stripe du centre.");
    }

    const appUrl = getAppUrl(req);
    const metadata = { account_type: "center", center_id: centerId, plan_key: planKey, cycle };

    const tax = await subscriptionTax();
    const { successUrl, cancelUrl } = appCheckoutUrls(appUrl, app, "abonnement-centre", {
      successUrl: `${appUrl}/dashboard/abonnement-centre?success=true&plan=${planKey}`,
      cancelUrl: `${appUrl}/dashboard/abonnement-centre?cancelled=true`,
    });
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      ...billingDetails,
      ...checkoutPage(elements, successUrl, cancelUrl),
      metadata,
      subscription_data: { ...tax.subscription_data, metadata },
    });

    return checkoutResponse(session, cancelUrl, { table: "training_centers", id: centerId });
  } catch (err) {
    return checkoutError("center-checkout", err);
  }
}
