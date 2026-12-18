/**
 * Espace candidat du site (/dashboard/candidat) : libellés et lectures.
 * Le candidat consulte ses candidatures, ses formations et son profil ;
 * postuler, la messagerie et la signature de contrat restent dans l'app
 * (mêmes règles métier que wesafe-app : cycle de statut, débutants…).
 */
import { supabase } from "@/lib/supabase/supabaseClient";
import { toneClass } from "@/lib/training/catalog";

const badges = (map) =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, className: toneClass(v.tone) }]));

/** Cycle de candidature (applications.current_status), libellés de l'app (ApplyCard). */
export const APPLICATION_STATUS = badges({
  applied: { tone: "info", label: "Candidature envoyée" },
  selected: { tone: "info", label: "Profil sélectionné" },
  contract_sent: { tone: "warning", label: "Contrat à signer" },
  contract_signed_candidate: { tone: "success", label: "Contrat signé" },
  contract_signed_pro: { tone: "success", label: "Contrat finalisé" },
  confirmed: { tone: "success", label: "Contrat finalisé" },
  rejected: { tone: "danger", label: "Non retenue" },
});

/** Signature d'un contrat vue du candidat (contracts.isSigned / isProSigned). */
export const CONTRACT_SIGN_STATUS = badges({
  to_sign: { tone: "warning", label: "À signer" },
  waiting_pro: { tone: "info", label: "En attente du recruteur" },
  signed: { tone: "success", label: "Signé" },
});

export const contractSignStatus = (c) =>
  c.isSigned && c.isProSigned ? "signed" : c.isSigned ? "waiting_pro" : "to_sign";

/** Ordre du cycle, pour la barre de progression. */
export const APPLICATION_STEPS = [
  "applied",
  "selected",
  "contract_sent",
  "contract_signed_candidate",
  "contract_signed_pro",
];

/** Une candidature attend-elle une action du candidat (dans l'app) ? */
export const applicationNeedsAction = (status) => status === "contract_sent";

/** En cours = ni refusée ni finalisée. */
export const isApplicationOpen = (status) =>
  !["rejected", "contract_signed_pro", "confirmed"].includes(status ?? "applied");

/** Statuts de vérification des documents (pending / verified / rejected). */
export const DOCUMENT_STATUS = badges({
  verified: { tone: "success", label: "Vérifié" },
  pending: { tone: "warning", label: "En cours de vérification" },
  rejected: { tone: "danger", label: "Refusé" },
  missing: { tone: "muted", label: "À envoyer dans l'app" },
});

export const documentStatus = (value) => (value && DOCUMENT_STATUS[value] ? value : "missing");

export async function currentCandidateId() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** Candidatures du candidat, les plus récentes d'abord (offres archivées comprises). */
export async function fetchMyApplications(candidateId) {
  const { data, error } = await supabase
    .from("applications")
    .select(
      "id, current_status, created_at, updated_at, job_id, jobs(id, title, city, contract_type, isLastMinute, status), companies(name, logo_url), contracts(id, isSigned, isProSigned, generated_at)",
    )
    .eq("candidate_id", candidateId)
    .order("updated_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Réservations de formation du candidat. */
export async function fetchMyBookings(candidateId) {
  const { data, error } = await supabase
    .from("training_bookings")
    .select(
      "id, status, cancelled_by, created_at, payment_status, payment_method, payment_note, payment_updated_at, training_sessions(id, start_date, end_date, schedule_details, trainings(id, title, location_type, city, training_centers(name, phone)))",
    )
    .eq("candidate_id", candidateId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Profil du candidat et statuts de ses documents. */
export async function fetchMyProfile(candidateId) {
  const [{ data: profile, error }, cnaps, diplomas, certifications] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, firstname, lastname, email, phone, city, postcode, is_public, is_beginner, id_verification_status, social_security_verification_status, phone_status, avatar_url",
      )
      .eq("id", candidateId)
      .single(),
    supabase.from("user_cnaps_cards").select("id, type, status, expires_at").eq("user_id", candidateId),
    supabase.from("user_diplomas").select("id, type, status, expires_at").eq("user_id", candidateId),
    supabase.from("user_certifications").select("id, type, status, expires_at").eq("user_id", candidateId),
  ]);
  if (error) throw error;
  // Colonne ajoutée par la migration des recyclages : lue à part pour ne rien bloquer si elle manque
  const { data: recycling, error: recyclingError } = await supabase
    .from("profiles")
    .select("recycling_alerts")
    .eq("id", candidateId)
    .single();
  return {
    profile,
    recyclingAlerts: recyclingError ? null : !!recycling?.recycling_alerts,
    documents: {
      cnaps: cnaps.data ?? [],
      diplomas: diplomas.data ?? [],
      certifications: certifications.data ?? [],
    },
  };
}

/** Préférence du candidat (is_public, recycling_alerts). */
export async function updateMyPreference(candidateId, field, value) {
  if (!["is_public", "recycling_alerts"].includes(field)) throw new Error("Préférence inconnue");
  const { error } = await supabase
    .from("profiles")
    .update({ [field]: value })
    .eq("id", candidateId);
  if (error) throw error;
}
