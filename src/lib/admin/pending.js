/**
 * Comptes « en attente » côté back-office : au moins un élément attend une
 * décision de l'équipe WeSafe (statut `pending`). Règle partagée par la page
 * Utilisateurs (filtre) et l'accueil admin (compteurs).
 *
 * Candidat : statuts de la fiche (profil, identité, sécurité sociale,
 * signature) ou un document professionnel (carte CNAPS, diplôme,
 * certification) à vérifier.
 */
import { supabase } from "@/lib/supabase/supabaseClient";

export const PENDING_PROFILE_FIELDS = [
  "profile_status",
  "id_verification_status",
  "social_security_verification_status",
  "signature_status",
];

export const PENDING_COMPANY_FIELDS = [
  "company_status",
  "kbis_verification_status",
  "signature_status",
  "stamp_status",
];

/** Tables des documents professionnels d'un candidat (colonnes user_id, status). */
export const PRO_DOCUMENT_TABLES = ["user_cnaps_cards", "user_diplomas", "user_certifications"];

/**
 * @param row profil
 * @param proDocs Map user_id → nombre de documents pro à vérifier (fetchPendingProDocuments)
 */
export const isPendingProfile = (row, proDocs) =>
  PENDING_PROFILE_FIELDS.some((f) => row?.[f] === "pending") || (proDocs?.get(row?.id) ?? 0) > 0;
export const isPendingCompany = (row) => PENDING_COMPANY_FIELDS.some((f) => row?.[f] === "pending");

/** Filtre PostgREST `.or()` équivalent (pour les compteurs). */
export const pendingOrFilter = (fields) => fields.map((f) => `${f}.eq.pending`).join(",");

/** Documents professionnels à vérifier, comptés par candidat. */
export async function fetchPendingProDocuments() {
  const results = await Promise.all(
    PRO_DOCUMENT_TABLES.map((table) => supabase.from(table).select("user_id").eq("status", "pending")),
  );
  const byUser = new Map();
  for (const { data } of results) {
    for (const { user_id: id } of data ?? []) byUser.set(id, (byUser.get(id) ?? 0) + 1);
  }
  return byUser;
}

/** Nombre de candidats avec au moins un élément en attente (fiche ou document pro). */
export async function countPendingProfiles() {
  const [{ data: profiles }, proDocs] = await Promise.all([
    supabase.from("profiles").select("id").or(pendingOrFilter(PENDING_PROFILE_FIELDS)),
    fetchPendingProDocuments(),
  ]);
  return new Set([...(profiles ?? []).map((p) => p.id), ...proDocs.keys()]).size;
}

/** Lien vers la page Candidats ou Entreprises filtrée sur les comptes en attente. */
export const pendingUsersHref = (tab) =>
  `/dashboard/${tab === "entreprises" || tab === "companies" ? "entreprises" : "candidats"}?filtre=en-attente`;
