import { NextResponse } from "next/server";

import { LAST_MINUTE } from "@/lib/billing/plans";
import { lastMinutePriceId } from "@/lib/billing/stripe-prices";
import { getAppUrl } from "@/lib/stripe/app-url";
import {
  appCheckoutUrls,
  billingDetails,
  checkoutError,
  checkoutPage,
  checkoutResponse,
  taxedPayment,
} from "@/lib/stripe/checkout";
import { ensureCompanyCustomer } from "@/lib/stripe/company-billing";
import { stripe } from "@/lib/stripe/stripe";
import { forbidUnlessOwner, refuseDemoPayment } from "@/lib/supabase/request-auth";

/**
 * Achat de crédits Last Minute (valables 12 mois, registre en base via le webhook) :
 *   { kind: "pack" }                 pack de 10 crédits (50 € HT)
 *   { kind: "unit", quantity: 1-20 } crédits à l'unité (6 € HT)
 * `returnTo` : page du site où revenir (offres ou facturation).
 */
export async function POST(req: Request) {
  try {
    const { companyId, kind = "pack", quantity = 1, returnTo, elements, app } = await req.json();
    const units = Number(quantity);
    if (
      !companyId ||
      (kind !== "pack" && kind !== "unit") ||
      (kind === "unit" && (!Number.isInteger(units) || units < 1 || units > LAST_MINUTE.maxUnitsPerPurchase))
    ) {
      return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
    }

    const denied = (await forbidUnlessOwner(req, companyId)) ?? refuseDemoPayment(companyId);
    if (denied) return denied;

    const customerId = await ensureCompanyCustomer(companyId);
    if (!customerId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });

    const credits = kind === "pack" ? LAST_MINUTE.pack.credits : units;
    const appUrl = getAppUrl(req);
    const back = returnTo === "my-jobs" ? "/dashboard/my-jobs" : "/dashboard/billing";
    const { successUrl, cancelUrl } = appCheckoutUrls(appUrl, app, "credits", {
      successUrl: `${appUrl}${back}?credits_success=true`,
      cancelUrl: `${appUrl}${back}?cancelled=true`,
    });
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "payment",
      ...(await taxedPayment({ price: await lastMinutePriceId(kind), quantity: kind === "pack" ? 1 : units })),
      ...billingDetails,
      ...checkoutPage(elements, successUrl, cancelUrl),
      metadata: {
        company_id: companyId,
        type: "lastminute_credits",
        credits_amount: String(credits),
        credits_kind: kind,
      },
    });

    return checkoutResponse(session, cancelUrl, { table: "companies", id: companyId });
  } catch (err) {
    return checkoutError("buy-credits", err);
  }
}
