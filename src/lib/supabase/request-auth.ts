// Serveur uniquement (routes API) : utilise la clé service role.
import { NextResponse } from "next/server";

import type { User } from "@supabase/supabase-js";

import { ACTION_LABELS, can, moduleLabel, normalizePermissions, PRESETS } from "@/lib/admin-permissions";
import { isDemoId } from "@/lib/demo";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Utilisateur authentifié d'une requête API, à partir du JWT Supabase envoyé
 * dans `Authorization: Bearer <access_token>` (voir `postWithAuth`).
 */
export async function getRequestUser(req: Request): Promise<User | null> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/**
 * Vérifie que l'appelant est bien le compte `ownerId` (entreprise ou centre :
 * leur id = auth.users.id). Renvoie la réponse d'erreur à retourner, sinon null.
 */
export async function forbidUnlessOwner(req: Request, ownerId: string): Promise<NextResponse | null> {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
  }
  if (user.id !== ownerId) {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }
  return null;
}

/** Paiements refusés aux comptes de démonstration (aucun abonnement ni achat réel). */
export function refuseDemoPayment(ownerId: string): NextResponse | null {
  if (!isDemoId(ownerId)) return null;
  return NextResponse.json({ error: "Compte de démonstration : les paiements sont désactivés." }, { status: 403 });
}

/** Vérifie que l'offre appartient à l'entreprise. */
export async function jobBelongsTo(jobId: string, companyId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("jobs")
    .select("id")
    .eq("id", jobId)
    .eq("company_id", companyId)
    .maybeSingle();
  return !!data;
}

/**
 * Vérifie que l'appelant est un super admin du site (table `admins`).
 * Renvoie la réponse d'erreur à retourner, sinon null.
 */
export async function forbidUnlessSuperAdmin(req: Request): Promise<NextResponse | null> {
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
  }
  const { data } = await supabaseAdmin.from("admins").select("role").eq("id", user.id).maybeSingle();
  if (data?.role !== "super_admin") {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }
  return null;
}

const TRAINING_DEFAULT = PRESETS.find((p) => p.key === "training")?.build() ?? {};

export type AdminAccess = { role: "admin" | "super_admin"; permissions: Record<string, string[]> };

/** Droits d'un compte admin (null si ce n'est pas un admin). */
export async function getAdminAccess(userId: string): Promise<AdminAccess | null> {
  let { data, error } = await supabaseAdmin.from("admins").select("role, permissions").eq("id", userId).maybeSingle();
  if (error) {
    // Colonne permissions absente (migration pas encore appliquée) : ancien fonctionnement
    ({ data } = await supabaseAdmin.from("admins").select("role").eq("id", userId).maybeSingle());
    if (data?.role === "admin") data = { ...data, permissions: TRAINING_DEFAULT };
  }
  if (!data) return null;
  return data.role === "super_admin"
    ? { role: "super_admin", permissions: {} }
    : { role: "admin", permissions: normalizePermissions(data.permissions) as Record<string, string[]> };
}

/**
 * Vérifie que l'appelant est un admin qui a le droit `action` sur la rubrique
 * `module` (ou l'une des rubriques d'une liste ; super admin : toujours). Renvoie la réponse d'erreur, sinon null.
 */
export async function forbidUnlessAdminCan(
  req: Request,
  module: string | string[],
  action = "read",
): Promise<NextResponse | null> {
  const modules = Array.isArray(module) ? module : [module];
  const user = await getRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
  }
  const access = await getAdminAccess(user.id);
  if (!modules.some((m) => can(access, m, action))) {
    return NextResponse.json(
      {
        error: `Droits insuffisants : « ${ACTION_LABELS[action] ?? action} » sur « ${modules.map(moduleLabel).join(" » ou « ")} ».`,
      },
      { status: 403 },
    );
  }
  return null;
}
