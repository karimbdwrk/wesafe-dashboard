import { NextResponse } from "next/server";

import { BillingConfigError } from "@/lib/billing/stripe-prices";
import {
  type AccountKind,
  cancelScheduledChange,
  confirmPlanChange,
  PlanChangeError,
  planStatus,
  previewPlanChange,
  settlePlanChange,
} from "@/lib/stripe/plan-change";
import { forbidUnlessOwner, refuseDemoPayment } from "@/lib/supabase/request-auth";

/**
 * Changement d'offre d'un abonnement en cours, sur le site (entreprises et centres) :
 * - `status` : offre, échéance, changement programmé ;
 * - `preview` : montant dû aujourd'hui (prorata TTC), prochain prélèvement, carte ;
 * - `confirm` : montée immédiate payée sur la carte enregistrée (3-D Secure → `clientSecret`),
 *   ou baisse programmée à l'échéance ;
 * - `settle` : après l'authentification 3-D Secure ;
 * - `cancel_scheduled` : annule le changement programmé.
 */
export async function POST(req: Request) {
  try {
    const { account, accountId, action, planKey, cycle, prorationDate, invoiceId } = await req.json();
    if ((account !== "company" && account !== "center") || !accountId) {
      return NextResponse.json({ error: "Compte manquant." }, { status: 400 });
    }
    const denied = (await forbidUnlessOwner(req, accountId)) ?? refuseDemoPayment(accountId);
    if (denied) return denied;
    const kind = account as AccountKind;

    switch (action) {
      case "status":
        return NextResponse.json(await planStatus(kind, accountId));
      case "preview":
        return NextResponse.json(await previewPlanChange(kind, accountId, planKey, cycle));
      case "confirm":
        return NextResponse.json(
          await confirmPlanChange(kind, accountId, planKey, cycle, Number(prorationDate) || null),
        );
      case "settle":
        if (typeof invoiceId !== "string") return NextResponse.json({ error: "Facture manquante." }, { status: 400 });
        return NextResponse.json(await settlePlanChange(kind, accountId, invoiceId));
      case "cancel_scheduled":
        return NextResponse.json(await cancelScheduledChange(kind, accountId));
      default:
        return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof PlanChangeError) {
      return NextResponse.json({ error: err.message, portal: err.portal }, { status: err.status });
    }
    console.error("[change-plan] Erreur:", err);
    const config = err instanceof BillingConfigError;
    return NextResponse.json(
      {
        error: config
          ? "Changement d'offre momentanément indisponible. Réessayez plus tard."
          : "Le changement d'offre n'a pas pu aboutir. Réessayez ou passez par « Gérer mon abonnement ».",
      },
      { status: config ? 503 : 500 },
    );
  }
}
