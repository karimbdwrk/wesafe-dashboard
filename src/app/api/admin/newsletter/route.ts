import { NextResponse } from "next/server";

import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Abonnés newsletter (super admin). La RLS n'ouvre que la lecture aux admins :
 * la suppression passe donc par cette route (service role).
 *   POST { action: "delete", ids }   → supprime, renvoie les lignes supprimées (pour l'annulation)
 *   POST { action: "restore", rows } → réinsère des lignes supprimées (bouton « Annuler »)
 */

type Row = { id: string; email: string; role: string | null; created_at: string };

const MAX_IDS = 1000;
const FIELDS = "id, email, role, created_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const denied = await forbidUnlessAdminCan(req, "newsletter", "delete");
  if (denied) return denied;

  const body = await req.json().catch(() => null);

  if (body?.action === "delete") {
    const ids: unknown = body.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_IDS || !ids.every((id) => UUID.test(String(id)))) {
      return fail("Requête invalide.");
    }
    const { data, error } = await supabaseAdmin.from("newsletter_subscribers").delete().in("id", ids).select(FIELDS);
    if (error) return fail(error.message, 500);
    return NextResponse.json({ deleted: data ?? [] });
  }

  if (body?.action === "restore") {
    const rows: unknown = body.rows;
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_IDS) return fail("Requête invalide.");
    const clean: Row[] = [];
    for (const r of rows as Partial<Row>[]) {
      if (!r || !UUID.test(String(r.id)) || typeof r.email !== "string" || !r.email.includes("@")) {
        return fail("Requête invalide.");
      }
      clean.push({
        id: String(r.id),
        email: r.email.trim().toLowerCase(),
        role: typeof r.role === "string" ? r.role : null,
        created_at: typeof r.created_at === "string" ? r.created_at : new Date().toISOString(),
      });
    }
    // Une adresse réinscrite entre-temps n'est pas dupliquée
    const { data: existing, error: readError } = await supabaseAdmin
      .from("newsletter_subscribers")
      .select("email")
      .in(
        "email",
        clean.map((r) => r.email),
      );
    if (readError) return fail(readError.message, 500);
    const taken = new Set((existing ?? []).map((r) => r.email.toLowerCase()));
    const toInsert = clean.filter((r) => !taken.has(r.email));
    if (toInsert.length === 0) return NextResponse.json({ restored: [] });
    const { data, error } = await supabaseAdmin
      .from("newsletter_subscribers")
      .upsert(toInsert, { onConflict: "id", ignoreDuplicates: true })
      .select(FIELDS);
    if (error) return fail(error.message, 500);
    return NextResponse.json({ restored: data ?? [] });
  }

  return fail("Requête invalide.");
}
