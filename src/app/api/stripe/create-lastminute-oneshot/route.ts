import { NextResponse } from "next/server";

import { lastMinutePriceId } from "@/lib/billing/stripe-prices";
import { getAppUrl } from "@/lib/stripe/app-url";
import { billingDetails, checkoutError, checkoutPage, checkoutResponse, taxedPayment } from "@/lib/stripe/checkout";
import { ensureCompanyCustomer } from "@/lib/stripe/company-billing";
import { stripe } from "@/lib/stripe/stripe";
import { forbidUnlessOwner, jobBelongsTo, refuseDemoPayment } from "@/lib/supabase/request-auth";

/**
 * Publier une offre Last Minute sans crédit disponible : achat d'1 crédit à l'unité
 * (6 € HT), consommé par le webhook pour cette offre, qui est alors publiée.
 */
export async function POST(req: Request) {
  try {
    const { companyId, jobId, elements } = await req.json();

    if (!companyId || !jobId) {
      return NextResponse.json({ error: "companyId et jobId sont requis." }, { status: 400 });
    }

    const denied = (await forbidUnlessOwner(req, companyId)) ?? refuseDemoPayment(companyId);
    if (denied) return denied;
    if (!(await jobBelongsTo(jobId, companyId))) {
      return NextResponse.json({ error: "Offre introuvable." }, { status: 404 });
    }

    const customerId = await ensureCompanyCustomer(companyId);
    if (!customerId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });

    const appUrl = getAppUrl(req);
    const successUrl = `${appUrl}/dashboard/my-jobs?lastminute_success=true&job_id=${jobId}`;
    const cancelUrl = `${appUrl}/dashboard/my-jobs?cancelled=true&job_id=${jobId}`;
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "payment",
      ...(await taxedPayment({ price: await lastMinutePriceId("unit"), quantity: 1 })),
      ...billingDetails,
      ...checkoutPage(elements, successUrl, cancelUrl),
      metadata: { company_id: companyId, job_id: jobId, type: "lastminute_oneshot" },
    });

    return checkoutResponse(session, cancelUrl, { table: "companies", id: companyId });
  } catch (err) {
    return checkoutError("create-lastminute-oneshot", err);
  }
}
