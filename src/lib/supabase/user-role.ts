import { supabase } from "@/lib/supabase/supabaseClient";

export type UserRole = "candidate" | "company" | "center" | "admin" | "super_admin";

/**
 * Rôle d'un compte, déduit des tables comme dans l'app (et dans le même ordre
 * que login-form) : profiles → candidat, admins super_admin, companies →
 * entreprise, training_centers → centre de formation, admins admin.
 * Renvoie "deleted" pour un compte supprimé, null si aucun rôle.
 */
export async function detectUserRole(userId: string): Promise<UserRole | "deleted" | null> {
  const [{ data: profile }, { data: admin }, { data: company }, { data: center }] = await Promise.all([
    supabase.from("profiles").select("id, profile_status").eq("id", userId).maybeSingle(),
    supabase.from("admins").select("role").eq("id", userId).maybeSingle(),
    supabase.from("companies").select("id, company_status").eq("id", userId).maybeSingle(),
    supabase.from("training_centers").select("id, status").eq("id", userId).maybeSingle(),
  ]);

  if (profile) return profile.profile_status === "deleted" ? "deleted" : "candidate";
  if (admin?.role === "super_admin") return "super_admin";
  if (company) return company.company_status === "deleted" ? "deleted" : "company";
  if (center) return center.status === "deleted" ? "deleted" : "center";
  if (admin?.role === "admin") return "admin";
  return null;
}

/** Cookie lu par le middleware pour filtrer les routes par rôle. */
export function setUserRoleCookie(role: UserRole, remember = true) {
  const maxAge = remember ? `; max-age=${30 * 24 * 60 * 60}` : "";
  // biome-ignore lint/suspicious/noDocumentCookie: même mécanisme que login-form
  document.cookie = `user_role=${role}; path=/; SameSite=Lax${maxAge}`;
}

/** Efface le cookie de rôle (déconnexion, compte sans rôle). */
export function clearUserRoleCookie() {
  // biome-ignore lint/suspicious/noDocumentCookie: même mécanisme que login-form
  document.cookie = "user_role=; path=/; SameSite=Lax; max-age=0";
}

/** Page d'arrivée par défaut d'un rôle. */
export function homeForRole(role: UserRole): string {
  return role === "center" ? "/dashboard/centre" : "/dashboard/default";
}

/**
 * Session locale d'un compte qui n'existe plus (supprimé de Supabase Auth, ou
 * sans rôle, ou statut `deleted`) : la session reste dans le localStorage, le
 * site affichait « Mon compte » et renvoyait le dashboard vers l'accueil sans
 * déconnecter. Vérifie auprès du serveur et ferme la session locale dans ce
 * cas. Une erreur réseau ne déconnecte pas (doute = on garde la session).
 * Une seule vérification par compte et par chargement de page.
 * @returns true si la session a été fermée.
 */
const orphanChecks = new Map<string, Promise<boolean>>();

export function dropOrphanSession(userId: string): Promise<boolean> {
  let check = orphanChecks.get(userId);
  if (!check) {
    check = isOrphanAccount(userId).then(async (orphan) => {
      if (!orphan) return false;
      clearUserRoleCookie();
      await supabase.auth.signOut({ scope: "local" });
      return true;
    });
    orphanChecks.set(userId, check);
  }
  return check;
}

async function isOrphanAccount(userId: string): Promise<boolean> {
  // getUser interroge le serveur : compte supprimé ou jeton révoqué → 401 / 403
  const { error: userError } = await supabase.auth.getUser();
  if (userError) {
    const status = (userError as { status?: number }).status;
    return status === 401 || status === 403;
  }
  const results = await Promise.all([
    supabase.from("profiles").select("profile_status").eq("id", userId).maybeSingle(),
    supabase.from("admins").select("role").eq("id", userId).maybeSingle(),
    supabase.from("companies").select("company_status").eq("id", userId).maybeSingle(),
    supabase.from("training_centers").select("status").eq("id", userId).maybeSingle(),
  ]);
  if (results.some((r) => r.error)) return false;
  const [profile, admin, company, center] = results.map((r) => r.data as Record<string, string> | null);
  if (admin) return false;
  if (profile) return profile.profile_status === "deleted";
  if (company) return company.company_status === "deleted";
  if (center) return center.status === "deleted";
  return true;
}
