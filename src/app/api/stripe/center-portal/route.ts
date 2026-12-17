import { NextResponse } from "next/server";

import { getAppUrl } from "@/lib/stripe/app-url";
import { centerPortalConfiguration, storedCenterCustomer } from "@/lib/stripe/center-billing";
import { stripe } from "@/lib/stripe/stripe";
import { forbidUnlessOwner, refuseDemoPayment } from "@/lib/supabase/request-auth";

/** Portail client Stripe d'un centre (configuration dédiée aux offres centres). */
export async function POST(req: Request) {
  try {
    const { centerId } = await req.json();
    if (!centerId) {
      return NextResponse.json({ error: "centerId manquant." }, { status: 400 });
    }

    const denied = (await forbidUnlessOwner(req, centerId)) ?? refuseDemoPayment(centerId);
    if (denied) return denied;

    const customerId = await storedCenterCustomer(centerId);
    if (!customerId) {
      return NextResponse.json({ error: "Aucun abonnement trouvé pour ce centre." }, { status: 404 });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      configuration: await centerPortalConfiguration(),
      return_url: `${getAppUrl(req)}/dashboard/abonnement-centre`,
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("[center-portal] Erreur:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'ouverture du portail." },
      { status: 500 },
    );
  }
}
