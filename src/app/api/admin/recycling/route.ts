import { NextResponse } from "next/server";

import { isDemoId } from "@/lib/demo";
import { forbidUnlessAdminCan } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Recyclages ciblés d'un centre, pour sa fiche du back-office.
 *
 * GET ?center=<id> → { available, total, last_30_days, last_sent_at }
 *
 * Mêmes chiffres que la RPC center_recycling_alert_stats() que voit le centre
 * (migration 20270210090000 de l'app) : alertes envoyées aux candidats qui
 * citaient une de ses sessions. Le journal recycling_alert_log n'est lisible
 * qu'en service role ; seuls des compteurs sortent d'ici, jamais les candidats.
 * Droit : « Voir » sur les centres.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Colonne center_ids absente : migration pas encore appliquée. */
const notInstalled = (message?: string) => /center_ids|does not exist|Could not find/i.test(message ?? "");

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("center") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const denied = await forbidUnlessAdminCan(req, "centers", "read");
  if (denied) return denied;
  if (isDemoId(id)) return NextResponse.json({ available: true, total: 0, last_30_days: 0, last_sent_at: null });

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const log = () => supabaseAdmin.from("recycling_alert_log").select("sent_at", { count: "exact", head: true });
  const [total, recent, last] = await Promise.all([
    log().contains("center_ids", [id]),
    log().contains("center_ids", [id]).gt("sent_at", since),
    supabaseAdmin
      .from("recycling_alert_log")
      .select("sent_at")
      .contains("center_ids", [id])
      .order("sent_at", { ascending: false })
      .limit(1),
  ]);
  const error = total.error ?? recent.error ?? last.error;
  if (error) {
    if (notInstalled(error.message)) return NextResponse.json({ available: false });
    return NextResponse.json({ error: "Lecture des recyclages ciblés impossible." }, { status: 500 });
  }

  return NextResponse.json({
    available: true,
    total: total.count ?? 0,
    last_30_days: recent.count ?? 0,
    last_sent_at: last.data?.[0]?.sent_at ?? null,
  });
}
