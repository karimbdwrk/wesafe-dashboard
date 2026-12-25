/**
 * Envoi des documents du candidat depuis le site, comme dans l'app :
 *   • pièce d'identité (wesafe-app/app/iddocumentverification.jsx) → bucket identity-documents ;
 *   • sécurité sociale (socialsecuritydocumentverification.jsx) → bucket identity-documents,
 *     numéro écrit dans profiles.social_security_number (recopié dans profile_sensitive par la base) ;
 *   • cartes CNAPS, diplômes, certifications et métiers (prodocs.jsx) → bucket pro-documents.
 * Mêmes chemins, mêmes colonnes, statut « pending » : l'équipe WeSafe vérifie ensuite.
 */
import { CERTIFICATIONS as CERTIFICATIONS_CONST } from "@/constants/certifications";
import { CNAPS_CARDS } from "@/constants/cnapscards";
import { DIPLOMAS as DIPLOMAS_CONST } from "@/constants/diplomas";
import { hoboRecycleDate } from "@/lib/candidate/hobo";
import { ssiapExpiry } from "@/lib/candidate/ssiap";
import { sstExpiry } from "@/lib/candidate/sst";
import { parseStorageUrl } from "@/lib/storage/signed-url";
import { supabase } from "@/lib/supabase/supabaseClient";

const IDENTITY_BUCKET = "identity-documents";
const PRO_BUCKET = "pro-documents";
// Destinataire des notifications « nouveau document » (même compte que l'app et notification-context)
const SUPERADMIN_ID = "c5f72d6f-7ab4-4e19-8b3b-12714740efad";

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const ID_TYPES = [
  { value: "national_id", label: "Carte nationale d'identité", needsBack: true },
  { value: "passport", label: "Passeport", needsBack: false },
  { value: "residence_permit", label: "Titre de séjour", needsBack: true },
];

export const SOCIAL_DOC_TYPES = [
  { value: "carte_vitale", label: "Carte Vitale" },
  { value: "social_security_certificate", label: "Attestation de droits" },
];

/** Types de documents pro, au format de l'app (code en majuscules = type enregistré). */
const toTypes = (map, extra = () => ({})) =>
  Object.entries(map)
    .map(([key, val]) => ({
      code: key.toUpperCase(),
      name: val.name,
      acronym: val.acronym,
      validity_years: val.validity_years ?? null,
      ...extra(val),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

export const PRO_DOC_CATEGORIES = [
  {
    key: "cnaps",
    table: "user_cnaps_cards",
    label: "Carte professionnelle CNAPS",
    short: "Carte CNAPS",
    hint: "Carte d'agent privé de sécurité, valable 5 ans",
    types: toTypes(CNAPS_CARDS, () => ({ validity_years: 5 })),
  },
  {
    key: "diploma",
    table: "user_diplomas",
    label: "Diplôme professionnel",
    short: "Diplôme",
    hint: "TFP APS, SSIAP 1/2/3, TFP ASC…",
    types: toTypes(DIPLOMAS_CONST),
  },
  {
    key: "certification",
    table: "user_certifications",
    label: "Certification",
    short: "Certification",
    hint: "SST, H0B0, formation au tir…",
    types: toTypes(CERTIFICATIONS_CONST, (val) => ({ renewal: val.renewal ?? null })),
  },
];

export const proDocCategory = (key) => PRO_DOC_CATEGORIES.find((c) => c.key === key);

/** Message d'erreur si le fichier ne convient pas, sinon null. */
export function fileError(file, { pdf = false } = {}) {
  if (!file) return "Ajoutez un fichier.";
  const okType = IMAGE_TYPES.includes(file.type) || (pdf && file.type === "application/pdf");
  if (!okType) {
    return pdf ? "Format accepté : photo (JPEG, PNG, WebP) ou PDF." : "Format accepté : photo (JPEG, PNG ou WebP).";
  }
  if (file.size > MAX_FILE_SIZE) return "Le fichier dépasse 10 Mo.";
  return null;
}

const extensionOf = (file) =>
  file.type === "application/pdf"
    ? "pdf"
    : file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : "jpg";

/** Envoie le fichier et renvoie l'URL au format enregistré par l'app (…/object/public/<bucket>/<chemin>). */
async function upload(bucket, path, file) {
  // Comme l'app : écrasement autorisé sur pro-documents seulement (la règle d'identity-documents ne permet que l'ajout)
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, upsert: bucket === PRO_BUCKET });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Pièce d'identité : recto (+ verso), date d'expiration, nationalité. */
export async function submitIdentity({ candidateId, type, front, back, validityDate, nationality }) {
  const stamp = Date.now();
  const path = (side, file) => `${candidateId}/${type}_${side}_${stamp}.${extensionOf(file)}`;
  const payload = { id_type: type, id_validity_date: validityDate, id_verification_status: "pending" };
  if (type === "passport") {
    payload.passport_url = await upload(IDENTITY_BUCKET, path("main", front), front);
  } else {
    const [frontUrl, backUrl] = await Promise.all([
      upload(IDENTITY_BUCKET, path("front", front), front),
      upload(IDENTITY_BUCKET, path("back", back), back),
    ]);
    payload[`${type}_front_url`] = frontUrl;
    payload[`${type}_back_url`] = backUrl;
  }
  // Carte d'identité ou passeport : nationalité française (comme l'app) ; titre de séjour : celle choisie
  const nat = type === "residence_permit" ? nationality : "FR";
  if (nat) payload.nationality = nat;
  const { error } = await supabase.from("profiles").update(payload).eq("id", candidateId);
  if (error) throw error;
}

/** Numéro de sécurité sociale enregistré (lisible par le titulaire seulement). */
export async function fetchSavedSsn(candidateId) {
  const { data } = await supabase
    .from("profile_sensitive")
    .select("social_security_number")
    .eq("id", candidateId)
    .maybeSingle();
  return data?.social_security_number || null;
}

/** « 1 85 05 78 006 084 36 » */
export function formatSsn(raw) {
  const d = String(raw ?? "")
    .replace(/\D/g, "")
    .slice(0, 15);
  return [d.slice(0, 1), d.slice(1, 3), d.slice(3, 5), d.slice(5, 7), d.slice(7, 10), d.slice(10, 13), d.slice(13, 15)]
    .filter(Boolean)
    .join(" ");
}

export async function submitSocialSecurity({ candidateId, type, file, ssn }) {
  const url = await upload(
    IDENTITY_BUCKET,
    `${candidateId}/social_security_${type}_${Date.now()}.${extensionOf(file)}`,
    file,
  );
  const { error } = await supabase
    .from("profiles")
    .update({
      social_security_doc_type: type,
      social_security_document_url: url,
      social_security_verification_status: "pending",
      social_security_number: ssn,
    })
    .eq("id", candidateId);
  if (error) throw error;
}

/** Date locale au format AAAA-MM-JJ (toISOString décalerait d'un jour en France). */
const toIsoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const addYears = (date, years) => {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
};

/** Échéance d'un document : SST = date d'obtention (ou du dernier MAC) + validité ; sinon la date saisie. */
export function proDocExpiry(type, date) {
  if (!date) return null;
  return type?.renewal ? addYears(date, type.validity_years || 2) : new Date(date);
}

/**
 * Carte CNAPS : renouvellement à demander au CNAPS au moins 3 mois avant
 * l'échéance ; carte expirée = plus d'exercice possible. Miroir de cnapsAdvice
 * dans wesafe-app/app/prodocs.jsx.
 * @returns {{ tone: "danger" | "warning", label: string, detail: string } | null}
 */
export function cnapsAdvice(expiresAt) {
  if (!expiresAt) return null;
  const days = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  if (days <= 0)
    return {
      tone: "danger",
      label: "Carte expirée : envoyez votre nouvelle carte",
      detail: "Vous ne pouvez plus exercer avec cette carte. Ajoutez la nouvelle dès que le CNAPS vous l'a délivrée.",
    };
  if (days <= 90)
    return {
      tone: "warning",
      label: "Renouvellement à demander au CNAPS",
      detail: "La demande se fait au moins 3 mois avant l'échéance. Ajoutez la nouvelle carte dès réception.",
    };
  return null;
}

const isExpired = (d) => !!d?.expires_at && new Date(d.expires_at).getTime() <= Date.now();

/**
 * Même document déjà au dossier (et non expiré) ? Un renouvellement qui va plus
 * loin que l'actuel est accepté (SST, nouvelle carte CNAPS avant l'échéance).
 */
export function isDuplicateProDoc(docs, category, type, date) {
  const newExpiry = date && (type.renewal || category === "cnaps") ? proDocExpiry(type, date) : null;
  return docs.some(
    (d) =>
      d._category === category &&
      String(d.type).toUpperCase() === type.code &&
      !isExpired(d) &&
      !(newExpiry && (!d.expires_at || new Date(d.expires_at) < newExpiry)),
  );
}

/**
 * @param ssiap SSIAP 1/2/3 : { obtainedAt, renewal: { type, date, file } | null, hours } —
 *   échéance = document le plus récent + 3 ans (recalculée en base)
 * @param sst SST : { obtainedAt, mac: { date, file } | null } — échéance = document le plus récent + 2 ans
 * @param hobo H0B0 : { trainingDate, employerFile | null } — recyclage conseillé = formation + 3 ans
 */
export async function submitProDoc({ candidateId, category, type, file, number, date, ssiap, sst, hobo }) {
  const cat = proDocCategory(category);
  const stamp = Date.now();
  const [url, renewalUrl] = await Promise.all([
    upload(PRO_BUCKET, `${candidateId}/${category}_${type.code}_${stamp}.${extensionOf(file)}`, file),
    ssiap?.renewal
      ? upload(
          PRO_BUCKET,
          `${candidateId}/${category}_${type.code}_${ssiap.renewal.type}_${stamp}.${extensionOf(ssiap.renewal.file)}`,
          ssiap.renewal.file,
        )
      : sst?.mac
        ? upload(
            PRO_BUCKET,
            `${candidateId}/${category}_${type.code}_mac_${stamp}.${extensionOf(sst.mac.file)}`,
            sst.mac.file,
          )
        : hobo?.employerFile
          ? upload(
              PRO_BUCKET,
              `${candidateId}/${category}_${type.code}_employer_${stamp}.${extensionOf(hobo.employerFile)}`,
              hobo.employerFile,
            )
          : null,
  ]);
  const expiry = ssiap
    ? ssiapExpiry(ssiap.obtainedAt, ssiap.renewal?.date)
    : sst
      ? sstExpiry(sst.obtainedAt, sst.mac?.date)
      : hobo
        ? hoboRecycleDate(hobo.trainingDate)
        : proDocExpiry(type, date);
  const row = {
    user_id: candidateId,
    type: type.code,
    expires_at: expiry ? toIsoDate(expiry) : null,
    document_url: url,
    status: "pending",
    ...(category === "cnaps" ? { number: number.trim() } : {}),
    ...(ssiap
      ? {
          obtained_at: ssiap.obtainedAt,
          renewal_type: ssiap.renewal?.type ?? null,
          renewal_date: ssiap.renewal?.date ?? null,
          renewal_document_url: renewalUrl,
          ssiap_hours: ssiap.hours ?? null,
        }
      : {}),
    ...(sst
      ? { issued_at: sst.obtainedAt, renewal_date: sst.mac?.date ?? null, renewal_document_url: renewalUrl }
      : {}),
    // H0B0 : date de fin de formation et titre d'habilitation d'un employeur (facultatif)
    ...(hobo ? { issued_at: hobo.trainingDate, employer_title_url: renewalUrl } : {}),
  };
  const { error } = await supabase.from(cat.table).insert(row);
  if (error) throw error;
  // Notification à l'équipe WeSafe (même contenu que l'app)
  await supabase.from("notifications").insert({
    recipient_id: SUPERADMIN_ID,
    actor_id: candidateId,
    type: "document_created",
    title: "Nouveau document à vérifier",
    body: `${category === "certification" ? "Certification" : cat.short} — ${type.acronym ? `${type.acronym} · ` : ""}${type.name}`,
    entity_type: category,
    is_read: false,
    metadata: { user_id: candidateId, document_type: type.code, category, table: cat.table },
  });
}

/**
 * SST déjà au dossier : ajoute le dernier MAC SST (et la date d'obtention d'un
 * ancien envoi qui n'en a pas) sur le même certificat, qui repasse en
 * vérification. RPC renew_my_sst (migration 20270128090000 de l'app).
 * @param mac { date, file } | null
 */
export async function renewMySst({ candidateId, doc, issuedAt, mac }) {
  const macUrl = mac
    ? await upload(PRO_BUCKET, `${candidateId}/certification_SST_mac_${Date.now()}.${extensionOf(mac.file)}`, mac.file)
    : null;
  const { error } = await supabase.rpc("renew_my_sst", {
    p_certification_id: doc.id,
    p_issued_at: doc.issued_at ? null : issuedAt || null,
    p_mac_date: mac?.date ?? null,
    p_mac_document_url: macUrl,
  });
  if (error) throw error;
  await supabase.from("notifications").insert({
    recipient_id: SUPERADMIN_ID,
    actor_id: candidateId,
    type: "document_created",
    title: "Nouveau document à vérifier",
    body: mac ? "Certification — MAC SST ajouté au SST" : "Certification — date du SST complétée",
    entity_type: "certification",
    is_read: false,
    metadata: { user_id: candidateId, document_type: "SST", category: "certification", table: "user_certifications" },
  });
}

/**
 * Retire un document du dossier : ligne supprimée, puis fichier (au mieux).
 * L'app tente une suppression logique (colonne isArchived) qui n'existe pas en base.
 */
export async function deleteProDoc(doc) {
  const { data, error } = await supabase
    .from(proDocCategory(doc._category).table)
    .delete()
    .eq("id", doc.id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Suppression refusée.");
  for (const url of [doc.document_url, doc.renewal_document_url, doc.employer_title_url]) {
    const file = parseStorageUrl(url);
    if (file) await supabase.storage.from(file.bucket).remove([file.path]);
  }
}

export async function saveJobCategories(candidateId, jobIds) {
  const { error } = await supabase.from("profiles").update({ job_categories: jobIds }).eq("id", candidateId);
  if (error) throw error;
}
