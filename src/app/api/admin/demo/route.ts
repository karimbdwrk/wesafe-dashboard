import { NextResponse } from "next/server";

import { forbidUnlessSuperAdmin } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Bac à sable de démonstration (super admin). Toute la logique est en base
 * (migration 20270104090000_demo_sandbox de wesafe-app) :
 *   GET                         → demo_status()
 *   POST { action: "enable" }   → demo_set_enabled(true)  (comptes débloqués, données visibles des comptes démo)
 *   POST { action: "disable" }  → demo_set_enabled(false) (comptes bannis, données masquées)
 *   POST { action: "reset" }    → demo_reset() + suppression des fichiers envoyés par les prospects
 *   POST { action: "password", password } → demo_set_password() (3 comptes de connexion)
 */

type Action = "enable" | "disable" | "reset" | "password";
const ACTIONS: Action[] = ["enable", "disable", "reset", "password"];

/** Comptes et centre de démo dont les fichiers sont supprimés à la réinitialisation. */
const DEMO_OWNER_IDS = [
  "de300000-0000-4000-8000-000000000001",
  "de300000-0000-4000-8000-000000000002",
  "de300000-0000-4000-8000-000000000003",
];

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Liste les fichiers sous un préfixe (deux niveaux de dossiers au plus). */
async function listFiles(bucket: string, prefix: string, depth = 0): Promise<string[]> {
  const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error || !data) return [];
  const files: string[] = [];
  for (const item of data) {
    const path = `${prefix}/${item.name}`;
    // Pas d'id = dossier
    if (item.id) files.push(path);
    else if (depth < 2) files.push(...(await listFiles(bucket, path, depth + 1)));
  }
  return files;
}

/** Fichiers envoyés par les prospects (logos, justificatifs) : supprimés au mieux, sans bloquer. */
async function clearDemoFiles(): Promise<number> {
  const targets: Array<[string, string]> = [];
  for (const id of DEMO_OWNER_IDS) {
    targets.push(["logos", id], ["training-documents", `centers/${id}`], ["training-documents", `trainers/${id}`]);
  }
  let removed = 0;
  for (const [bucket, prefix] of targets) {
    const files = await listFiles(bucket, prefix);
    if (files.length === 0) continue;
    const { error } = await supabaseAdmin.storage.from(bucket).remove(files);
    if (!error) removed += files.length;
  }
  return removed;
}

async function status() {
  const { data, error } = await supabaseAdmin.rpc("demo_status");
  if (error) {
    // Migration pas encore appliquée
    if (error.code === "PGRST202" || error.code === "42883") {
      return fail("La migration du bac à sable de démo n'est pas appliquée sur Supabase.", 503);
    }
    return fail(error.message, 500);
  }
  return NextResponse.json(data);
}

export async function GET(req: Request) {
  const denied = await forbidUnlessSuperAdmin(req);
  if (denied) return denied;
  return status();
}

export async function POST(req: Request) {
  const denied = await forbidUnlessSuperAdmin(req);
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const action = body?.action as Action;
  if (!ACTIONS.includes(action)) return fail("Requête invalide.");

  if (action === "enable" || action === "disable") {
    const { error } = await supabaseAdmin.rpc("demo_set_enabled", { p_enabled: action === "enable" });
    if (error) return fail(error.message, 500);
  }

  if (action === "password") {
    const password = typeof body?.password === "string" ? body.password : "";
    if (password.length < 8) return fail("Le mot de passe doit contenir au moins 8 caractères.");
    const { error } = await supabaseAdmin.rpc("demo_set_password", { p_password: password });
    if (error) return fail(error.message, error.code === "P0001" ? 400 : 500);
  }

  if (action === "reset") {
    const { error } = await supabaseAdmin.rpc("demo_reset");
    if (error) return fail(`Réinitialisation impossible : ${error.message}`, 500);
    await clearDemoFiles().catch(() => 0);
  }

  return status();
}
