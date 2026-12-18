import { NextResponse } from "next/server";

import type { User } from "@supabase/supabase-js";

import { normalizePermissions } from "@/lib/admin-permissions";
import { forbidUnlessSuperAdmin, getRequestUser } from "@/lib/supabase/request-auth";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/**
 * Comptes d'administration du site (super admin) : table `admins` (id, role) et
 * comptes Supabase Auth correspondants.
 *   GET                                         → liste (e-mail, rôle, création, dernière connexion)
 *   POST { action: "create", email, password, role, permissions }
 *        → nouveau compte Auth (e-mail confirmé, mot de passe provisoire) + ligne admins
 *   POST { action: "role", id, role }           → change le rôle (admin ↔ super_admin)
 *   POST { action: "permissions", id, permissions } → droits d'un admin (rubrique → actions,
 *        voir src/lib/admin-permissions.js ; ignorés pour un super admin, qui a tout)
 *   POST { action: "revoke", id }               → retire l'accès : ligne admins supprimée, connexion bloquée
 * Garde-fous : jamais sur son propre compte, et il reste toujours au moins un super admin.
 * Un compte admin n'a ni profil candidat, ni entreprise, ni centre : l'adresse doit être libre.
 */

const ROLES = ["admin", "super_admin"] as const;
type Role = (typeof ROLES)[number];
const BAN_FOREVER = "876000h"; // ~100 ans
const MIN_PASSWORD = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isRole = (v: unknown): v is Role => ROLES.includes(v as Role);

type Permissions = Record<string, string[]>;
const cleanPermissions = (v: unknown) => normalizePermissions(v) as Permissions;

const summary = (id: string, role: string, user: User | null, permissions: unknown = {}) => ({
  id,
  role,
  permissions: role === "super_admin" ? {} : cleanPermissions(permissions),
  email: user?.email ?? null,
  created_at: user?.created_at ?? null,
  last_sign_in_at: user?.last_sign_in_at ?? null,
});

async function superAdminCount() {
  const { count } = await supabaseAdmin
    .from("admins")
    .select("id", { count: "exact", head: true })
    .eq("role", "super_admin");
  return count ?? 0;
}

export async function GET(req: Request) {
  const denied = await forbidUnlessSuperAdmin(req);
  if (denied) return denied;
  const me = await getRequestUser(req);

  let rows: { id: string; role: string; permissions?: unknown }[] | null = null;
  let permissionsReady = true;
  const withPermissions = await supabaseAdmin.from("admins").select("id, role, permissions");
  if (withPermissions.error) {
    // Migration des droits pas encore appliquée
    permissionsReady = false;
    const legacy = await supabaseAdmin.from("admins").select("id, role");
    if (legacy.error) return fail("Chargement des administrateurs impossible.", 500);
    rows = legacy.data;
  } else {
    rows = withPermissions.data;
  }
  const admins = await Promise.all(
    (rows ?? []).map(async (a) => {
      const { data: auth } = await supabaseAdmin.auth.admin.getUserById(a.id);
      return summary(a.id, a.role, auth?.user ?? null, a.permissions);
    }),
  );
  admins.sort((a, b) => (a.email ?? "").localeCompare(b.email ?? ""));
  return NextResponse.json({ admins, me: me?.id ?? null, permissionsReady });
}

export async function POST(req: Request) {
  const denied = await forbidUnlessSuperAdmin(req);
  if (denied) return denied;
  const me = await getRequestUser(req);
  const body = await req.json().catch(() => null);

  switch (body?.action) {
    case "create": {
      const email = String(body.email ?? "")
        .trim()
        .toLowerCase();
      const password = String(body.password ?? "");
      if (!EMAIL.test(email) || email.length > 254) return fail("Adresse e-mail invalide.");
      if (password.length < MIN_PASSWORD || password.length > 72) {
        return fail(`Le mot de passe doit contenir entre ${MIN_PASSWORD} et 72 caractères.`);
      }
      if (!isRole(body.role)) return fail("Rôle invalide.");

      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { wesafe_admin: true },
      });
      if (error || !created?.user) {
        const exists = error?.code === "email_exists" || /already/i.test(error?.message ?? "");
        return exists
          ? fail("Cette adresse a déjà un compte WeSafe : utilisez une autre adresse pour le compte admin.", 409)
          : fail(error?.message || "Création du compte impossible.", 500);
      }

      const permissions = body.role === "super_admin" ? {} : cleanPermissions(body.permissions);
      let { error: insertError } = await supabaseAdmin
        .from("admins")
        .insert({ id: created.user.id, role: body.role, permissions });
      if (insertError && /permissions/.test(insertError.message ?? "")) {
        // Colonne permissions absente (migration pas encore appliquée)
        ({ error: insertError } = await supabaseAdmin.from("admins").insert({ id: created.user.id, role: body.role }));
      }
      if (insertError) {
        // Pas de compte Auth orphelin sans rôle
        await supabaseAdmin.auth.admin.deleteUser(created.user.id);
        return fail("Enregistrement du rôle impossible, le compte n'a pas été créé.", 500);
      }
      return NextResponse.json({ admin: summary(created.user.id, body.role, created.user, permissions) });
    }

    case "role": {
      const id = String(body.id ?? "");
      if (!UUID.test(id) || !isRole(body.role)) return fail("Requête invalide.");
      if (id === me?.id) return fail("Vous ne pouvez pas modifier votre propre rôle.");
      const { data: current } = await supabaseAdmin.from("admins").select("role").eq("id", id).maybeSingle();
      if (!current) return fail("Administrateur introuvable.", 404);
      if (current.role === "super_admin" && body.role !== "super_admin" && (await superAdminCount()) <= 1) {
        return fail("Il doit rester au moins un super admin.");
      }
      const { error } = await supabaseAdmin.from("admins").update({ role: body.role }).eq("id", id);
      if (error) return fail("Changement de rôle impossible.", 500);
      return NextResponse.json({ id, role: body.role });
    }

    case "permissions": {
      const id = String(body.id ?? "");
      if (!UUID.test(id)) return fail("Requête invalide.");
      if (id === me?.id) return fail("Vous ne pouvez pas modifier vos propres droits.");
      const permissions = cleanPermissions(body.permissions);
      const { data: updated, error } = await supabaseAdmin
        .from("admins")
        .update({ permissions })
        .eq("id", id)
        .eq("role", "admin")
        .select("id");
      if (error) return fail("Enregistrement des droits impossible.", 500);
      if (!updated?.length) return fail("Administrateur introuvable (un super admin a déjà tous les droits).", 404);
      return NextResponse.json({ id, permissions });
    }

    case "revoke": {
      const id = String(body.id ?? "");
      if (!UUID.test(id)) return fail("Requête invalide.");
      if (id === me?.id) return fail("Vous ne pouvez pas retirer votre propre accès.");
      const { data: current } = await supabaseAdmin.from("admins").select("role").eq("id", id).maybeSingle();
      if (!current) return fail("Administrateur introuvable.", 404);
      if (current.role === "super_admin" && (await superAdminCount()) <= 1) {
        return fail("Il doit rester au moins un super admin.");
      }
      const { error } = await supabaseAdmin.from("admins").delete().eq("id", id);
      if (error) return fail("Retrait de l'accès impossible.", 500);
      // Connexion bloquée (sessions ouvertes : expirent dans l'heure)
      const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(id, {
        ban_duration: BAN_FOREVER,
        app_metadata: { wesafe_admin: false, wesafe_admin_revoked_at: new Date().toISOString() },
      });
      if (banError) {
        return NextResponse.json({ id, warning: "Accès retiré, mais la connexion n'a pas pu être bloquée." });
      }
      return NextResponse.json({ id });
    }

    default:
      return fail("Action inconnue.");
  }
}
