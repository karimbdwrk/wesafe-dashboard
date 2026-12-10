import type { User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase/supabaseClient";
import { homeForRole, type UserRole } from "@/lib/supabase/user-role";

export type AccountIdentity = {
  role: UserRole;
  /** Prénom et nom (candidat, admin) ou nom de la structure (entreprise, centre). */
  name: string;
  avatarUrl: string | null;
  /** Personne : avatar rond ; structure : logo carré arrondi. */
  kind: "person" | "organization";
  /** Libellé court de l'espace (« Espace entreprise »…). */
  spaceLabel: string;
  /** Page d'accueil de l'espace. */
  home: string;
};

const SPACE_LABEL: Record<UserRole, string> = {
  candidate: "Espace candidat",
  company: "Espace entreprise",
  center: "Espace centre de formation",
  admin: "Administration",
  super_admin: "Administration",
};

/**
 * Nom et avatar du compte connecté, rôle déduit dans le même ordre que
 * `detectUserRole` (profiles → admins super_admin → companies → training_centers
 * → admins admin). Renvoie null si aucun rôle (ou compte supprimé).
 */
export async function fetchAccountIdentity(user: User): Promise<AccountIdentity | null> {
  const [{ data: profile }, { data: admin }, { data: company }, { data: center }] = await Promise.all([
    supabase.from("profiles").select("firstname, lastname, avatar_url, profile_status").eq("id", user.id).maybeSingle(),
    supabase.from("admins").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("companies").select("name, logo_url, company_status").eq("id", user.id).maybeSingle(),
    supabase.from("training_centers").select("name, logo_url").eq("id", user.id).maybeSingle(),
  ]);

  const fallbackName = (user.user_metadata?.full_name as string | undefined) || user.email || "Mon compte";
  const build = (
    role: UserRole,
    name: string | null | undefined,
    avatarUrl: string | null | undefined,
    kind: AccountIdentity["kind"],
  ): AccountIdentity => ({
    role,
    name: name?.trim() || fallbackName,
    avatarUrl: avatarUrl || null,
    kind,
    spaceLabel: SPACE_LABEL[role],
    home: homeForRole(role),
  });

  if (profile) {
    if (profile.profile_status === "deleted") return null;
    const fullName = [profile.firstname, profile.lastname].filter(Boolean).join(" ");
    return build("candidate", fullName, profile.avatar_url, "person");
  }
  if (admin?.role === "super_admin") {
    return build("super_admin", user.user_metadata?.full_name, user.user_metadata?.avatar_url, "person");
  }
  if (company) {
    if (company.company_status === "deleted") return null;
    return build("company", company.name, company.logo_url, "organization");
  }
  if (center) return build("center", center.name, center.logo_url, "organization");
  if (admin?.role === "admin") {
    return build("admin", user.user_metadata?.full_name, user.user_metadata?.avatar_url, "person");
  }
  return null;
}
