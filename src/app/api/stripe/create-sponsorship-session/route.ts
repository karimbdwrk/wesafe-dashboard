import { NextResponse } from "next/server";

import { cents, SPONSORSHIP, type SponsorshipKey } from "@/lib/billing/plans";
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
import { forbidUnlessOwner, jobBelongsTo, refuseDemoPayment } from "@/lib/supabase/request-auth";

/** Sponsoring d'une annonce : prix HT de la grille (SPONSORSHIP) + TVA 20 %. */
export async function POST(req: Request) {
  try {
    const { companyId, jobId, duration, elements, app } = await req.json();

    if (!companyId || !jobId || !duration) {
      return NextResponse.json({ error: "companyId, jobId et duration sont requis." }, { status: 400 });
    }

    const denied = (await forbidUnlessOwner(req, companyId)) ?? refuseDemoPayment(companyId);
    if (denied) return denied;
    if (!(await jobBelongsTo(jobId, companyId))) {
      return NextResponse.json({ error: "Offre introuvable." }, { status: 404 });
    }

    const offer = SPONSORSHIP[duration as SponsorshipKey];
    if (!offer) {
      return NextResponse.json({ error: "Durée de sponsoring invalide." }, { status: 400 });
    }

    const customerId = await ensureCompanyCustomer(companyId);
    if (!customerId) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });

    const appUrl = getAppUrl(req);
    const { successUrl, cancelUrl } = appCheckoutUrls(appUrl, app, "sponsoring", {
      successUrl: `${appUrl}/dashboard/my-jobs?sponsorship_success=true&job_id=${jobId}`,
      cancelUrl: `${appUrl}/dashboard/my-jobs?cancelled=true&job_id=${jobId}&source=sponsoring`,
    });
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "payment",
      ...(await taxedPayment({
        price_data: {
          currency: "eur",
          unit_amount: cents(offer.priceHT),
          tax_behavior: "exclusive",
          product_data: { name: `Sponsoring d'annonce — ${offer.label}` },
        },
        quantity: 1,
      })),
      ...billingDetails,
      ...checkoutPage(elements, successUrl, cancelUrl),
      metadata: { company_id: companyId, job_id: jobId, type: "job_sponsorship", sponsorship_duration: duration },
    });

    return checkoutResponse(session, cancelUrl, { table: "companies", id: companyId });
  } catch (err) {
    return checkoutError("create-sponsorship-session", err);
  }
}
