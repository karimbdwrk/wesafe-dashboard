/**
 * Espace centre de formation (côté centre). Miroir des règles de l'app :
 * wesafe-app/constants/trainingRequirements.js (documents) et
 * wesafe-app/app/trainingcenterdocument.jsx (envoi). Le statut « pending » est
 * forcé en base par trigger ; seul un admin valide ou refuse.
 */
import { supabase } from "@/lib/supabase/supabaseClient";
import { TRAINING_DOCUMENTS_BUCKET } from "@/lib/training/training";

/** Compte qui reçoit les notifications « nouveau centre / document à vérifier » (comme dans l'app). */
const SUPERADMIN_ID = "c5f72d6f-7ab4-4e19-8b3b-12714740efad";

/**
 * Documents légaux du centre, vérifiés une seule fois.
 * maxAgeMonths : ancienneté maximale de la date d'émission.
 * needsExpiresAt : date de fin de validité à saisir.
 */
export const CENTER_DOCUMENTS = [
  {
    code: "nda",
    label: "Déclaration d'activité (NDA)",
    shortLabel: "NDA",
    description: "Récépissé de déclaration d'activité de prestataire de formation délivré par la DREETS.",
    needsIssuedAt: false,
    needsExpiresAt: false,
  },
  {
    code: "kbis",
    label: "Extrait K-BIS",
    shortLabel: "K-BIS",
    description: "Extrait d'immatriculation au RCS de moins de 3 mois.",
    needsIssuedAt: true,
    maxAgeMonths: 3,
    needsExpiresAt: false,
  },
  {
    code: "urssaf",
    label: "Attestation de vigilance URSSAF",
    shortLabel: "URSSAF",
    description: "Attestation de moins de 6 mois. Elle sera à renouveler à son échéance.",
    needsIssuedAt: true,
    maxAgeMonths: 6,
    needsExpiresAt: false,
  },
  {
    code: "rc_pro",
    label: "Attestation d'assurance RC PRO",
    shortLabel: "RC PRO",
    description: "Attestation de responsabilité civile professionnelle en cours de validité.",
    needsIssuedAt: false,
    needsExpiresAt: true,
  },
];

/** Formats acceptés par le bucket (10 Mo max). HEIC exclu : illisible dans la plupart des navigateurs. */
export const ACCEPTED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

const todayISO = () => new Date().toISOString().slice(0, 10);

/**
 * Document « courant » d'un type : le plus récent en attente, sinon le plus
 * récent validé, sinon le dernier envoi (refusé / expiré). Un document validé
 * dont l'échéance est passée est présenté comme expiré.
 */
export function getCurrentCenterDocument(documents = [], code) {
  const sorted = documents
    .filter((d) => d.type === code)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (!sorted.length) return null;
  const doc = sorted.find((d) => d.status === "pending") || sorted.find((d) => d.status === "verified") || sorted[0];
  if (doc.status === "verified" && doc.expires_at && doc.expires_at < todayISO()) {
    return { ...doc, status: "expired" };
  }
  return doc;
}

/** Nombre de documents validés (non expirés) sur 4. */
export const countVerifiedCenterDocuments = (documents = []) =>
  CENTER_DOCUMENTS.filter((d) => getCurrentCenterDocument(documents, d.code)?.status === "verified").length;

export const countPendingCenterDocuments = (documents = []) =>
  CENTER_DOCUMENTS.filter((d) => getCurrentCenterDocument(documents, d.code)?.status === "pending").length;

// ─── Accès tant que le centre n'est pas validé ──────────────────────────────

/** Pages ouvertes avant validation : celles qui servent à faire valider le centre, l'abonnement et les réglages du compte. */
const CENTER_OPEN_PATHS = [
  "/dashboard/centre/profil",
  "/dashboard/centre/documents",
  "/dashboard/abonnement-centre",
  "/dashboard/reglages",
];

export const isCenterVerified = (center) => center?.status === "verified";

/**
 * Page réservée aux centres validés ? (formations, réservations, formateurs,
 * recrutement). Source unique pour le menu, l'accueil et CenterGuard.
 */
export function isCenterPathLocked(path, verified) {
  if (verified || path === "/dashboard/centre") return false;
  return !CENTER_OPEN_PATHS.some((open) => path === open || path.startsWith(`${open}/`));
}

/** Pourquoi c'est verrouillé, selon le statut du centre. */
export function centerLockMessage(status) {
  if (status === "rejected") return "Votre dossier a été refusé. Consultez le motif sur l'accueil de votre espace.";
  if (status === "suspended") return "Votre centre est suspendu. Contactez le support WeSafe pour le réactiver.";
  return "Cette section s'ouvrira dès que l'équipe WeSafe aura validé votre centre. En attendant, complétez votre fiche et envoyez vos documents légaux.";
}

/** État du compte : ce qui se passe et quoi faire (même logique que l'accueil de l'app). */
export function centerBanner(center, documents = []) {
  const total = CENTER_DOCUMENTS.length;
  const verified = countVerifiedCenterDocuments(documents);
  if (center?.status === "rejected") {
    return {
      tone: "danger",
      title: "Dossier refusé",
      message: center.rejection_reason || "Votre centre n'a pas été validé. Contactez le support pour en savoir plus.",
    };
  }
  if (center?.status === "suspended") {
    return {
      tone: "muted",
      title: "Compte suspendu",
      message: "Vos formations ne sont plus visibles. Contactez le support.",
    };
  }
  if (center?.status === "verified" && verified === total) {
    return {
      tone: "success",
      title: "Centre vérifié",
      message: "Vos formations publiées sont visibles par les candidats.",
    };
  }
  const sent = verified + countPendingCenterDocuments(documents);
  const missing = sent < total;
  // Compte pas encore validé : même bandeau que dans l'app
  if (center?.status !== "verified") {
    return {
      tone: "warning",
      title: "Compte en attente de validation",
      message: missing
        ? `Envoyez vos ${total} documents légaux pour que notre équipe vérifie votre centre (${sent}/${total} envoyé${sent > 1 ? "s" : ""}).`
        : "Votre centre est en cours de vérification par notre équipe. Vous serez notifié dès que votre compte sera activé (généralement sous 24–48h).",
      footnote: missing ? null : "En cas de question : support@wesafeapp.fr",
      cta: missing,
    };
  }
  // Centre déjà vérifié mais un document est à renouveler
  if (missing) {
    return {
      tone: "info",
      title: "Complétez votre dossier",
      message: "Un document légal est à renouveler pour que vos formations restent visibles.",
      cta: true,
    };
  }
  return {
    tone: "warning",
    title: "Vérification en cours",
    message: "Notre équipe vérifie vos nouveaux documents. Vos formations restent visibles en attendant.",
  };
}

/** Centre connecté et ses documents. */
export async function fetchMyCenter() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { center: null, documents: [] };
  const [{ data: center }, { data: documents }] = await Promise.all([
    supabase.from("training_centers").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("training_center_documents")
      .select("id, type, file_path, issued_at, expires_at, status, rejection_reason, created_at")
      .eq("center_id", user.id),
  ]);
  return { center, documents: documents ?? [] };
}

const monthsAgoISO = (months) => {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString().slice(0, 10);
};

/** Erreur de saisie d'un envoi de document, ou "" si tout est bon. */
export function validateDocumentInput(def, { file, issuedAt, expiresAt }) {
  if (!file) return "Choisissez un fichier.";
  if (!ACCEPTED_FILE_TYPES.includes(file.type)) return "Format accepté : PDF, JPG, PNG ou WebP.";
  if (file.size > MAX_FILE_SIZE) return "Le fichier dépasse 10 Mo.";
  if (def.needsIssuedAt) {
    if (!issuedAt) return "Indiquez la date d'émission.";
    if (issuedAt > todayISO()) return "La date d'émission ne peut pas être dans le futur.";
    if (def.maxAgeMonths && issuedAt < monthsAgoISO(def.maxAgeMonths)) {
      return `Le document doit dater de moins de ${def.maxAgeMonths} mois.`;
    }
  }
  if (def.needsExpiresAt) {
    if (!expiresAt) return "Indiquez la date de fin de validité.";
    if (expiresAt <= todayISO()) return "La date de fin de validité doit être dans le futur.";
  }
  return "";
}

const extensionOf = (mime) => (mime === "application/pdf" ? "pdf" : mime === "image/jpeg" ? "jpg" : mime.split("/")[1]);

/**
 * Envoie un document légal : fichier dans centers/<id>/ puis ligne en base
 * (statut « pending » forcé). Remplace l'envoi encore en attente du même type.
 */
export async function submitCenterDocument({ center, def, file, issuedAt, expiresAt, replacing }) {
  // Fichier envoyé d'abord : un échec ici laisse l'ancien envoi intact.
  const path = `centers/${center.id}/${def.code}_${Date.now()}.${extensionOf(file.type)}`;
  const { error: uploadError } = await supabase.storage
    .from(TRAINING_DOCUMENTS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;

  // Un seul document en attente par type (index unique) : on retire l'ancien.
  if (replacing?.status === "pending") {
    const { error } = await supabase.from("training_center_documents").delete().eq("id", replacing.id);
    if (error) {
      await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove([path]);
      throw error;
    }
    await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove([replacing.file_path]);
  }

  const { error: insertError } = await supabase.from("training_center_documents").insert({
    center_id: center.id,
    type: def.code,
    file_path: path,
    issued_at: def.needsIssuedAt ? issuedAt : null,
    expires_at: def.needsExpiresAt ? expiresAt : null,
  });
  if (insertError) {
    await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove([path]);
    throw insertError;
  }

  // Prévenir l'admin (non bloquant)
  await supabase
    .from("notifications")
    .insert({
      recipient_id: SUPERADMIN_ID,
      actor_id: center.id,
      type: "document_created",
      title: "Nouveau document à vérifier",
      body: `${center.name || "Centre de formation"} — ${def.label}`,
      entity_type: "training_center",
      entity_id: center.id,
    })
    .then(({ error }) => error && console.warn("Notification admin non envoyée :", error));
}

/**
 * Crée la fiche du centre pour le compte connecté (miroir de
 * wesafe-app/app/createtrainingcenter.jsx). Statut « pending » et offre
 * Standard forcés en base ; un compte candidat ou entreprise est refusé par trigger.
 */
export async function createMyCenter({
  userId,
  email,
  name,
  phone,
  website,
  description,
  siret,
  nda,
  address,
  complement,
}) {
  const { error } = await supabase.from("training_centers").insert({
    id: userId,
    name: name.trim(),
    email,
    phone: phone?.trim() || null,
    website: website?.trim() || null,
    description: description?.trim() || null,
    siret,
    nda_number: nda,
    street: address.street,
    address_complement: complement?.trim() || null,
    postcode: address.postcode,
    city: address.city,
    department_code: address.department_code,
    latitude: address.latitude,
    longitude: address.longitude,
  });
  if (error) throw error;

  // Prévenir l'admin d'un nouveau centre à vérifier (non bloquant)
  await supabase
    .from("notifications")
    .insert({
      recipient_id: SUPERADMIN_ID,
      actor_id: userId,
      type: "training_center_created",
      title: "Nouveau centre de formation à vérifier",
      body: name.trim(),
      entity_type: "training_center",
      entity_id: userId,
    })
    .then(({ error: notifError }) => notifError && console.warn("Notification admin non envoyée :", notifError));
  // L'email de bienvenue part de la base à l'insertion de cette notification (send-training-email)
}

/** Chiffres regroupés au fil de la saisie (« 12345 » → « 123 45 » pour [3, 3…]). */
function groupDigits(s, groups) {
  const digits = String(s ?? "").replace(/\D/g, "");
  const parts = [];
  let i = 0;
  for (const size of groups) {
    if (i >= digits.length) break;
    parts.push(digits.slice(i, i + size));
    i += size;
  }
  return parts.join(" ");
}

/** SIRET lisible, même incomplet : « 123 456 789 00012 ». */
export const formatSiret = (s = "") => groupDigits(s, [3, 3, 3, 5]);
/** NDA lisible, même incomplet : « 84 69 1234569 » (région, département, numéro). */
export const formatNda = (s = "") => groupDigits(s, [2, 2, 7]);
