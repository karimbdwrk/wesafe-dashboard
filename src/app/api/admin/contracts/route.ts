import { NextResponse } from "next/server";

import { isDemoId } from "@/lib/demo";
import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

// Colonnes exposées à l'admin : jamais les instantanés complets (candidate_snapshot
// contient le numéro de sécurité sociale et les pièces d'identité).
const LIST_COLUMNS =
  "id, created_at, generated_at, job_id, company_id, candidate_id, job_title, contract_type, start_date, end_date, hourly_rate, total_hours, isSigned, isProSigned, signed_at_candidate, signed_at_company, pdf_url";

type Named = { id: string; name: string };

/** Contrats générés par les entreprises, avec le nom de l'entreprise et du candidat. */
export async function GET(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "contracts", "read");
  if (denied) return denied;

  const { data: contracts, error } = await supabaseAdmin
    .from("contracts")
    .select(LIST_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) {
    console.error("[admin/contracts]", error);
    return NextResponse.json({ error: "Chargement des contrats impossible." }, { status: 500 });
  }

  // Jamais de données de démo dans le back-office (bac à sable, voir /dashboard/demo)
  const rows = (contracts ?? []).filter((c) => !isDemoId(c.company_id) && !isDemoId(c.candidate_id));
  const companyIds = [...new Set(rows.map((c) => c.company_id).filter(Boolean))];
  const candidateIds = [...new Set(rows.map((c) => c.candidate_id).filter(Boolean))];

  const [{ data: companies }, { data: profiles }] = await Promise.all([
    companyIds.length
      ? supabaseAdmin.from("companies").select("id, name, logo_url").in("id", companyIds)
      : Promise.resolve({ data: [] }),
    candidateIds.length
      ? supabaseAdmin.from("profiles").select("id, firstname, lastname, avatar_url").in("id", candidateIds)
      : Promise.resolve({ data: [] }),
  ]);

  const companyById = new Map<string, Named & { avatar: string | null }>(
    (companies ?? []).map((c) => [c.id, { id: c.id, name: c.name || "—", avatar: c.logo_url ?? null }]),
  );
  const candidateById = new Map<string, Named & { avatar: string | null }>(
    (profiles ?? []).map((p) => [
      p.id,
      {
        id: p.id,
        name: [p.firstname, p.lastname].filter(Boolean).join(" ") || "—",
        avatar: p.avatar_url ?? null,
      },
    ]),
  );

  return NextResponse.json({
    contracts: rows.map((c) => ({
      ...c,
      company: companyById.get(c.company_id) ?? null,
      candidate: candidateById.get(c.candidate_id) ?? null,
    })),
  });
}
