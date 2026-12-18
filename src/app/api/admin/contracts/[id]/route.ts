import { NextResponse } from "next/server";

import { isDemoId } from "@/lib/demo";
import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/** Texte du contrat (HTML généré par l'app) pour l'aperçu admin. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await forbidUnlessAdminCan(req, "contracts", "read");
  if (denied) return denied;

  const { id } = await params;
  const { data, error } = await supabaseAdmin
    .from("contracts")
    .select("id, job_title, contract_html, pdf_url, company_id, candidate_id")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("[admin/contracts/id]", error);
    return NextResponse.json({ error: "Chargement du contrat impossible." }, { status: 500 });
  }
  if (!data || isDemoId(data.company_id) || isDemoId(data.candidate_id)) {
    return NextResponse.json({ error: "Contrat introuvable." }, { status: 404 });
  }
  const { company_id: _company, candidate_id: _candidate, ...contract } = data;
  return NextResponse.json({ contract: { ...contract, contract_html: await signStorageUrls(contract.contract_html) } });
}

// Le HTML enregistré contient les liens des signatures et du tampon ; ces
// buckets deviennent privés : on les remplace par des liens temporaires.
const STORAGE_URL_RE =
  /https?:\/\/[^"'\s)]+\/storage\/v1\/object\/(?:(?:public|sign|authenticated)\/)?(signatures|stamps)\/([^"'\s)?#]+)(?:\?[^"'\s)]*)?/g;

async function signStorageUrls(html: string | null) {
  if (!html) return html;
  const urls = [...new Set(html.match(STORAGE_URL_RE) ?? [])];
  let out = html;
  for (const url of urls) {
    const [, bucket, path] = new RegExp(STORAGE_URL_RE.source).exec(url) ?? [];
    if (!bucket || !path) continue;
    const { data } = await supabaseAdmin.storage.from(bucket).createSignedUrl(decodeURIComponent(path), 3600);
    if (data?.signedUrl) out = out.split(url).join(data.signedUrl);
  }
  return out;
}
