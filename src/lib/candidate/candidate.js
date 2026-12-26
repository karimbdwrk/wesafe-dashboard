/**
 * Espace candidat du site (/dashboard/candidat) : libellés et lectures.
 * Le candidat consulte ses candidatures, ses documents, ses formations et son
 * profil, envoie ses documents et signe ses contrats ; seules la signature
 * manuscrite et le tampon restent réservés à l'app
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
  confirmed: { tone: "success", label: "Mission confirmée" },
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

/**
 * Parcours d'une candidature, comme dans l'app : sans contrat, le recruteur
 * confirme directement la mission (envoyée → sélectionné → mission confirmée) ;
 * avec contrat (Premium), il passe par l'envoi et les deux signatures.
 */
const DIRECT_STEPS = ["applied", "selected", "confirmed"];
const CONTRACT_STATUSES = ["contract_sent", "contract_signed_candidate", "contract_signed_pro"];

export function applicationPath(status, hasContract = false) {
  if (status === "confirmed") return DIRECT_STEPS;
  return hasContract || CONTRACT_STATUSES.includes(status) ? APPLICATION_STEPS : DIRECT_STEPS;
}

/** Une candidature attend-elle une action du candidat (signer le contrat) ? */
export const applicationNeedsAction = (status) => status === "contract_sent";

/** En cours = ni refusée ni finalisée. */
export const isApplicationOpen = (status) =>
  !["rejected", "contract_signed_pro", "confirmed"].includes(status ?? "applied");

/** Statuts de vérification des documents (pending / verified / rejected). */
export const DOCUMENT_STATUS = badges({
  verified: { tone: "success", label: "Vérifié" },
  pending: { tone: "warning", label: "En cours de vérification" },
  rejected: { tone: "danger", label: "Refusé" },
  missing: { tone: "muted", label: "À envoyer" },
  // Affichage seulement (pas un statut en base) : document vérifié ou en attente mais périmé
  expired: { tone: "danger", label: "Expiré" },
});

export const documentStatus = (value) => (value && DOCUMENT_STATUS[value] ? value : "missing");

/** Validation du profil par l'équipe (profiles.profile_status). */
export const PROFILE_STATUS = badges({
  verified: { tone: "success", label: "Profil vérifié" },
  pending: { tone: "warning", label: "Validation en cours" },
  rejected: { tone: "danger", label: "Dossier à corriger" },
});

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

/**
 * Conversations avec les centres, par réservation : le centre a-t-il écrit,
 * et combien de messages non lus.
 */
export async function fetchBookingMessaging(candidateId, bookingIds) {
  if (!bookingIds.length) return {};
  const { data } = await supabase
    .from("training_booking_messages")
    .select("booking_id, sender_id, is_read")
    .in("booking_id", bookingIds);
  const byBooking = {};
  for (const m of data ?? []) {
    if (!byBooking[m.booking_id]) byBooking[m.booking_id] = { exists: true, centerHasWritten: false, unread: 0 };
    const entry = byBooking[m.booking_id];
    if (m.sender_id !== candidateId) {
      entry.centerHasWritten = true;
      if (!m.is_read) entry.unread += 1;
    }
  }
  return byBooking;
}

/** Une candidature du candidat, avec son historique de statut et ses contrats. */
export async function fetchMyApplication(candidateId, applicationId) {
  const { data, error } = await supabase
    .from("applications")
    .select(
      "id, current_status, created_at, updated_at, job_id, jobs(id, title, city, postcode, contract_type, isLastMinute, status), companies(id, name, logo_url, subscription_status, company_status), contracts(id, isSigned, isProSigned, generated_at)",
    )
    .eq("id", applicationId)
    .eq("candidate_id", candidateId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Historique lu à part : pas de clé étrangère applications ↔ application_status_events en base,
  // l'imbrication PostgREST échoue (PGRST200).
  const { data: events } = await supabase
    .from("application_status_events")
    .select("id, status, created_at, updated_by")
    .eq("application_id", applicationId);
  return { ...data, application_status_events: events ?? [] };
}

/** Messages non lus envoyés par l'entreprise sur une candidature. */
export async function countUnreadMessages(candidateId, applicationId) {
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("apply_id", applicationId)
    .neq("sender_id", candidateId)
    .or("is_read.is.false,is_read.is.null");
  return count ?? 0;
}

/** Réservations de formation du candidat. */
export async function fetchMyBookings(candidateId) {
  const { data, error } = await supabase
    .from("training_bookings")
    .select(
      "id, status, cancelled_by, created_at, payment_status, payment_method, payment_note, payment_updated_at, training_sessions(id, start_date, end_date, schedule_details, trainings(id, title, location_type, city, training_centers(id, name, phone, subscription_status)))",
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
        "id, firstname, lastname, email, phone, birthday, city, postcode, is_public, is_beginner, id_verification_status, social_security_verification_status, phone_status, avatar_url, signature_url, signature_status, profile_status, reject_message, job_categories",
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

/** Dossier du candidat : statut du profil, identité, sécurité sociale, métiers et documents pro. */
export async function fetchMyDocuments(candidateId) {
  const [{ data: profile, error }, cnaps, diplomas, certifications] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, profile_status, reject_message, is_beginner, job_categories, driving_licenses, nationality, id_type, id_verification_status, id_validity_date, national_id_front_url, national_id_back_url, passport_url, residence_permit_front_url, residence_permit_back_url, social_security_verification_status, social_security_doc_type, social_security_document_url",
      )
      .eq("id", candidateId)
      .single(),
    supabase
      .from("user_cnaps_cards")
      // Toutes les colonnes : rejection_reason n'existe qu'après la migration 20270131090000
      .select("*")
      .eq("user_id", candidateId)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_diplomas")
      // Toutes les colonnes : celles du recyclage SSIAP n'existent qu'après la migration 20270126090000
      .select("*")
      .eq("user_id", candidateId)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_certifications")
      // Toutes les colonnes : celles du MAC SST n'existent qu'après la migration 20270127090000
      .select("*")
      .eq("user_id", candidateId)
      .order("created_at", { ascending: false }),
  ]);
  if (error) throw error;
  // Motifs de refus (pièce d'identité, sécurité sociale) : profile_sensitive, lisible par le seul titulaire.
  // Toutes les colonnes : elles n'existent qu'après la migration 20270201090000 de l'app.
  const { data: sensitive } = await supabase.from("profile_sensitive").select("*").eq("id", candidateId).maybeSingle();
  return {
    profile: {
      ...profile,
      id_rejection_reason: sensitive?.id_rejection_reason ?? null,
      social_security_rejection_reason: sensitive?.social_security_rejection_reason ?? null,
    },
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
