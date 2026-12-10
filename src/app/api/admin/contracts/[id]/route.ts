import { NextResponse } from "next/server";

import { forbidUnlessSuperAdmin } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/** Texte du contrat (HTML généré par l'app) pour l'aperçu admin. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await forbidUnlessSuperAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  const { data, error } = await supabaseAdmin
    .from("contracts")
    .select("id, job_title, contract_html, pdf_url")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("[admin/contracts/id]", error);
    return NextResponse.json({ error: "Chargement du contrat impossible." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Contrat introuvable." }, { status: 404 });
  return NextResponse.json({ contract: data });
}
