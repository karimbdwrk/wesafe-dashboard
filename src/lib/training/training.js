/**
 * Feature centres de formation, côté back-office. Schéma, RPC et règles :
 * wesafe-app/supabase/migrations/*training*.sql.
 */
import { toast } from "sonner";

import { supabase } from "@/lib/supabase/supabaseClient";

/** Bucket privé des justificatifs (centers/<id>/…, trainers/<id>/…). */
export const TRAINING_DOCUMENTS_BUCKET = "training-documents";

export const CENTER_STATUS = {
  pending: { label: "En attente", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" },
  verified: { label: "Vérifié", className: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300" },
  rejected: { label: "Refusé", className: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300" },
  suspended: { label: "Suspendu", className: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300" },
  deleted: { label: "Supprimé", className: "bg-muted text-muted-foreground" },
};

export const DOCUMENT_STATUS = {
  pending: CENTER_STATUS.pending,
  verified: { label: "Validé", className: CENTER_STATUS.verified.className },
  rejected: { label: "Refusé", className: CENTER_STATUS.rejected.className },
  expired: { label: "Expiré", className: CENTER_STATUS.suspended.className },
};

export const CENTER_PLAN_LABELS = {
  center_standard: "Standard",
  center_plus: "Plus",
  center_premium: "Premium",
};

/** Libellés des documents (miroir de training_document_label() en base). */
export const DOCUMENT_LABELS = {
  nda: "Déclaration d'activité (NDA)",
  kbis: "Extrait K-BIS",
  urssaf: "Attestation de vigilance URSSAF",
  rc_pro: "Attestation d'assurance RC PRO",
  identity: "Pièce d'identité",
  cnaps_trainer_card: "Carte professionnelle CNAPS de formateur",
  trainer_certificate: "Attestation de formation de formateur",
  specialty_diploma: "Diplôme ou certificat de la spécialité",
  experience_proof: "Justificatif d'expérience professionnelle",
  ssiap_diploma: "Diplôme SSIAP",
  weapons_instructor: "Monitorat armes et tir",
  dog_instructor: "Monitorat cynophile",
  sst_trainer: "Certificat de formateur SST",
  prap_trainer: "Certificat de formateur PRAP",
  first_aid_trainer: "Certificat de formateur aux premiers secours",
  sst_trainer_of_trainers: "Certificat de formateur de formateurs SST",
};

export const documentLabel = (type) => DOCUMENT_LABELS[type] ?? type;

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** « 12 déc. 2026 » ; accepte date SQL (AAAA-MM-JJ) ou timestamp. */
export function formatDate(value) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

/** Date SQL passée (document expiré). */
export function isPast(dateValue) {
  if (!dateValue) return false;
  const today = new Date().toISOString().slice(0, 10);
  return dateValue < today;
}

/** Libellés des catégories de formation (table training_categories). */
export async function fetchCategoryLabels() {
  const { data } = await supabase.from("training_categories").select("code, label");
  return Object.fromEntries((data ?? []).map((c) => [c.code, c.label]));
}

/** Ouvre un justificatif dans un nouvel onglet (URL signée de 5 min). */
export async function openTrainingDocument(filePath) {
  // Onglet ouvert tout de suite : un window.open après un await est bloqué par Safari
  const tab = window.open("", "_blank");
  const { data, error } = await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).createSignedUrl(filePath, 300);
  if (error || !data?.signedUrl) {
    tab?.close();
    toast.error("Impossible d'ouvrir le document.");
    return;
  }
  if (tab) tab.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

/** Message lisible d'une erreur Supabase / RPC (les RPC lèvent des messages en français). */
export function errorMessage(error, fallback = "Une erreur est survenue.") {
  return error?.message || fallback;
}

/**
 * Retire le statut de formateur d'un candidat créé par erreur : supprime la
 * ligne `trainers` (policy admin `is_wesafe_admin()`), ce qui efface en cascade
 * justificatifs, spécialités, rattachements aux centres et affectations aux
 * formations. Le profil candidat (`profiles`) est conservé.
 * Les fichiers des justificatifs sont supprimés du bucket au préalable.
 * @returns {Promise<{ error: object | null, removedFiles: number }>}
 */
export async function removeTrainerRole(trainerId) {
  const { data: docs, error: docsError } = await supabase
    .from("trainer_documents")
    .select("file_path")
    .eq("trainer_id", trainerId);
  if (docsError) return { error: docsError, removedFiles: 0 };

  const paths = [...new Set((docs ?? []).map((d) => d.file_path).filter(Boolean))];
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove(paths);
    // Fichiers orphelins sans gravité : on n'empêche pas le retrait du statut
    if (storageError) console.warn("[removeTrainerRole] fichiers non supprimés :", storageError);
  }

  const { data, error } = await supabase.from("trainers").delete().eq("id", trainerId).select("id");
  if (error) return { error, removedFiles: 0 };
  if (!data?.length)
    return { error: { message: "Aucun formateur supprimé (droits insuffisants ?)." }, removedFiles: 0 };
  return { error: null, removedFiles: paths.length };
}
