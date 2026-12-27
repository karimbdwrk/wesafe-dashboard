import { NextResponse } from "next/server";

import { paymentHistory } from "@/lib/stripe/payment-history";
import { forbidUnlessAdminCan, getRequestUser } from "@/lib/supabase/request-auth";

/**
 * Historique des paiements (factures Stripe) d'une entreprise ou d'un centre :
 * le compte lui-même, ou un admin ayant « Voir » sur la rubrique du compte ou sur Finance.
 */
export async function POST(req: Request) {
  try {
    const { account, accountId } = await req.json();
    if ((account !== "company" && account !== "center") || !accountId) {
      return NextResponse.json({ error: "Compte manquant." }, { status: 400 });
    }
    const user = await getRequestUser(req);
    if (!user) return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
    if (user.id !== accountId) {
      const denied = await forbidUnlessAdminCan(
        req,
        [account === "center" ? "centers" : "companies", "finance"],
        "read",
      );
      if (denied) return denied;
    }
    const payments = await paymentHistory(account, accountId);
    return NextResponse.json({ payments: payments ?? [] });
  } catch (err) {
    console.error("[billing/payments] Erreur:", err);
    return NextResponse.json({ error: "Historique des paiements indisponible." }, { status: 500 });
  }
}
