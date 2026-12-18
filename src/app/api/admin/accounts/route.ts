import { NextResponse } from "next/server";

import type { User } from "@supabase/supabase-js";

import { forbidUnlessAdminCan, getRequestUser } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Modération des comptes par le super admin : bloquer / débloquer, supprimer / restaurer
 * un candidat, une entreprise ou un centre de formation.
 *
 * - Bloquer : statut « suspended » + bannissement Supabase Auth (plus de connexion ni de
 *   renouvellement de session, dans l'app comme sur le site).
 * - Supprimer : comme la suppression demandée par l'utilisateur dans l'app (statut « deleted »,
 *   `deletion_date` à 30 jours, connexion refusée), plus le bannissement. Restaurable pendant ce délai.
 *
 * Le statut d'avant est gardé dans `app_metadata.wesafe_moderation` du compte Auth pour être
 * rétabli au déblocage / à la restauration (à défaut : « pending », nouvelle validation).
 */

type AccountType = "candidate" | "company" | "center";
type Action = "block" | "unblock" | "delete" | "restore";

const ACCOUNTS: Record<AccountType, { table: string; column: string }> = {
  candidate: { table: "profiles", column: "profile_status" },
  company: { table: "companies", column: "company_status" },
  center: { table: "training_centers", column: "status" },
};

const ACTIONS: Action[] = ["block", "unblock", "delete", "restore"];
const BAN_FOREVER = "876000h"; // ~100 ans
const PURGE_DELAY_DAYS = 30;
const MODERATED = ["suspended", "deleted"];

type Moderation = {
  previous_status?: string;
  previous_reason?: string | null;
  action?: Action;
  reason?: string | null;
  at?: string;
  by?: string;
};

/** Rubrique des droits admin de chaque type de compte (src/lib/admin-permissions.js). */
const MODULE_OF: Record<AccountType, string> = { candidate: "candidates", company: "companies", center: "centers" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

const isBanned = (user: User | null) => !!user?.banned_until && new Date(user.banned_until).getTime() > Date.now();

/** État de modération d'un compte (connexion bloquée ou non), pour la fiche admin. */
export async function GET(req: Request) {
  const denied = await forbidUnlessAdminCan(req, Object.values(MODULE_OF), "read");
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!UUID.test(id)) return fail("Requête invalide.");
  const [{ data: authData }, { data: adminRow }] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(id),
    supabaseAdmin.from("admins").select("id").eq("id", id).maybeSingle(),
  ]);
  const user = authData?.user ?? null;
  const moderation = (user?.app_metadata?.wesafe_moderation ?? null) as Moderation | null;
  return NextResponse.json({
    exists: !!user,
    isAdmin: !!adminRow,
    banned: isBanned(user),
    reason: moderation?.reason ?? null,
    at: moderation?.at ?? null,
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const action = body?.action as Action;
  const type = body?.type as AccountType;
  // Bloquer, supprimer et leurs annulations : droit « Supprimer » de la rubrique du compte
  const denied = await forbidUnlessAdminCan(req, MODULE_OF[type] ?? Object.values(MODULE_OF), "delete");
  if (denied) return denied;
  const admin = await getRequestUser(req);

  const id = typeof body?.id === "string" ? body.id : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  const account = ACCOUNTS[type];
  if (!ACTIONS.includes(action) || !account || !UUID.test(id)) return fail("Requête invalide.");
  if (id === admin?.id) return fail("Vous ne pouvez pas modérer votre propre compte.", 403);

  // Les comptes d'administration ne se modèrent pas d'ici
  const { data: adminRow } = await supabaseAdmin.from("admins").select("id").eq("id", id).maybeSingle();
  if (adminRow) return fail("Ce compte est un compte d'administration.", 403);

  const { data: row, error: rowError } = await supabaseAdmin
    .from(account.table)
    .select(type === "center" ? `id, ${account.column}, rejection_reason` : `id, ${account.column}`)
    .eq("id", id)
    .maybeSingle();
  if (rowError) {
    console.error("[admin/accounts] lecture", rowError);
    return fail("Lecture du compte impossible.", 500);
  }
  if (!row) return fail("Compte introuvable.", 404);
  const fields = row as unknown as Record<string, string | null>;
  const current = fields[account.column] ?? null;

  const { data: authData } = await supabaseAdmin.auth.admin.getUserById(id);
  const authUser = authData?.user ?? null;
  const moderation = (authUser?.app_metadata?.wesafe_moderation ?? {}) as Moderation;

  if (action === "block" && current === "deleted") return fail("Ce compte est supprimé : restaurez-le d'abord.", 409);
  if (action === "unblock" && current !== "suspended" && !isBanned(authUser)) {
    return fail("Ce compte n'est pas bloqué.", 409);
  }
  if (action === "restore" && current !== "deleted") return fail("Ce compte n'est pas supprimé.", 409);
  if (action === "delete" && current === "deleted") return fail("Ce compte est déjà supprimé.", 409);

  const now = new Date();
  const setAuth = (attrs: { ban_duration: string; app_metadata: Record<string, unknown> }) =>
    authUser ? supabaseAdmin.auth.admin.updateUserById(id, attrs) : Promise.resolve({ error: null });

  if (action === "block" || action === "delete") {
    // Statut à rétablir plus tard : celui d'avant la première mesure (un compte bloqué puis supprimé
    // retrouve son statut d'origine)
    const previous =
      current && !MODERATED.includes(current) ? current : (moderation.previous_status ?? (current || "pending"));
    const update: Record<string, unknown> = { [account.column]: action === "block" ? "suspended" : "deleted" };
    if (action === "delete") {
      update.deletion_date = new Date(now.getTime() + PURGE_DELAY_DAYS * 86_400_000).toISOString();
    }
    if (type === "center" && action === "block") {
      update.rejection_reason = reason || "Compte bloqué par l'administration WeSafe.";
    }

    // Bannissement d'abord : si la mise à jour échoue, on le retire
    const { error: banError } = await setAuth({
      ban_duration: BAN_FOREVER,
      app_metadata: {
        wesafe_moderation: {
          previous_status: previous,
          // Motif d'un centre refusé, écrasé par celui du blocage
          previous_reason:
            current && !MODERATED.includes(current)
              ? (fields.rejection_reason ?? null)
              : (moderation.previous_reason ?? null),
          action,
          reason: reason || null,
          at: now.toISOString(),
          by: admin?.id,
        },
      },
    });
    if (banError) {
      console.error("[admin/accounts] bannissement", banError);
      return fail("Blocage de la connexion impossible.", 500);
    }
    const { error } = await supabaseAdmin.from(account.table).update(update).eq("id", id);
    if (error) {
      console.error("[admin/accounts] mise à jour", error);
      await setAuth({
        ban_duration: isBanned(authUser) ? BAN_FOREVER : "none",
        app_metadata: { wesafe_moderation: moderation },
      });
      return fail("Mise à jour du compte impossible.", 500);
    }
    return NextResponse.json({ status: update[account.column], deletion_date: update.deletion_date ?? null });
  }

  // Débloquer / restaurer : statut d'avant la mesure, puis levée du bannissement. Un statut déjà
  // changé depuis le blocage (ex. revalidé à la main) est conservé.
  const previous =
    moderation.previous_status && !MODERATED.includes(moderation.previous_status)
      ? moderation.previous_status
      : "pending";
  const status = current && MODERATED.includes(current) ? previous : current;
  if (status !== current) {
    const update: Record<string, unknown> = { [account.column]: status };
    if (action === "restore") update.deletion_date = null;
    if (type === "center") update.rejection_reason = moderation.previous_reason ?? null;
    const { error } = await supabaseAdmin.from(account.table).update(update).eq("id", id);
    if (error) {
      console.error("[admin/accounts] mise à jour", error);
      return fail("Mise à jour du compte impossible.", 500);
    }
  }
  const { error: unbanError } = await setAuth({ ban_duration: "none", app_metadata: { wesafe_moderation: null } });
  if (unbanError) {
    console.error("[admin/accounts] levée du bannissement", unbanError);
    return fail("Statut rétabli, mais la connexion reste bloquée. Réessayez.", 500);
  }
  return NextResponse.json({ status, deletion_date: null });
}
