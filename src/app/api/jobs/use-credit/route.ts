import { NextResponse } from "next/server";

import { forbidUnlessOwner } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Ancienne route de débit d'un crédit Last Minute. Le débit se fait désormais
 * en base à la publication de l'offre (trigger jobs.last_minute_credit,
 * migration 20270115090000 de l'app) : la route ne débite plus rien et renvoie
 * le solde, pour un onglet du site resté ouvert sur l'ancienne version.
 */
export async function POST(req: Request) {
  const { companyId } = await req.json();

  if (!companyId) {
    return NextResponse.json({ error: "companyId manquant." }, { status: 400 });
  }

  const denied = await forbidUnlessOwner(req, companyId);
  if (denied) return denied;

  const { data: company, error } = await supabaseAdmin
    .from("companies")
    .select("last_minute_credits")
    .eq("id", companyId)
    .single();

  if (error || !company) {
    return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, remaining: company.last_minute_credits ?? 0 });
}
