import { NextResponse } from "next/server";

import { isDemoId } from "@/lib/demo";
import { forbidUnlessAdminCan, getRequestUser } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Relances des dossiers d'inscription incomplets (migration
 * 20270119090000_onboarding_reminders de l'app).
 *
 * GET  ?type=candidate|company|center&id=… → ce qui manque, relances déjà envoyées
 * POST { type, id }                       → relance immédiate (notification + push + email)
 *
 * Les relances automatiques (J+2, J+7, J+21) partent du cron en base ; ici, le
 * bouton « Relancer » des fiches du back-office. Droits : « Voir » pour lire,
 * « Modifier » pour relancer, sur la rubrique du type de compte.
 */

type AccountType = "candidate" | "company" | "center";

const MODULE_OF: Record<AccountType, string> = { candidate: "candidates", company: "companies", center: "centers" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isType = (v: unknown): v is AccountType => v === "candidate" || v === "company" || v === "center";

/** Fonctions SQL absentes : migration pas encore appliquée. */
const notInstalled = (message?: string) =>
  /function .* does not exist|Could not find the function/i.test(message ?? "");

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const type = params.get("type");
  const id = params.get("id") ?? "";
  if (!isType(type) || !UUID.test(id)) return fail("Requête invalide.");
  const denied = await forbidUnlessAdminCan(req, MODULE_OF[type], "read");
  if (denied) return denied;
  if (isDemoId(id)) return NextResponse.json({ available: false });

  const [items, log] = await Promise.all([
    supabaseAdmin.rpc("onboarding_missing_items", { p_type: type, p_id: id }),
    supabaseAdmin
      .from("onboarding_reminder_log")
      .select("step, sent_at, sent_by, items")
      .eq("account_id", id)
      .order("sent_at", { ascending: false })
      .limit(10),
  ]);
  if (notInstalled(items.error?.message)) return NextResponse.json({ available: false });
  if (items.error || log.error) return fail("Lecture du dossier impossible.", 500);

  return NextResponse.json({ available: true, items: items.data ?? [], log: log.data ?? [] });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { type, id } = body ?? {};
  if (!isType(type) || typeof id !== "string" || !UUID.test(id)) return fail("Requête invalide.");
  const denied = await forbidUnlessAdminCan(req, MODULE_OF[type], "update");
  if (denied) return denied;
  if (isDemoId(id)) return fail("Compte de démonstration : pas de relance.");

  const user = await getRequestUser(req);
  const { data, error } = await supabaseAdmin.rpc("admin_send_onboarding_reminder", {
    p_type: type,
    p_id: id,
    p_admin: user?.id ?? null,
  });
  if (error) {
    if (notInstalled(error.message)) return fail("Relances indisponibles : migration à appliquer.", 503);
    // Refus métier (compte pas en attente, dossier complet…) : message en français de la fonction
    return fail(error.code === "P0001" ? error.message : "La relance n'a pas pu être envoyée.", 400);
  }
  return NextResponse.json({ ok: true, notificationId: data });
}
