/**
 * Espace formateur du candidat sur le site (/dashboard/candidat/formateur).
 * Mêmes règles que l'app (app/trainerspace.jsx) : spécialités groupées
 * (table trainer_specialty_groups), pièce d'identité du profil candidat,
 * justificatifs communs (category_code NULL) valables pour toutes les
 * spécialités. Envoi des justificatifs : miroir de app/trainerdocument.jsx ;
 * offres de formateur : app/trainerjoboffers.jsx et trainerjoboffer.jsx.
 */

import { supabase } from "@/lib/supabase/supabaseClient";
import { ACCEPTED_FILE_TYPES, MAX_FILE_SIZE } from "@/lib/training/center";
import { TRAINING_DOCUMENTS_BUCKET } from "@/lib/training/training";

const SUPERADMIN_ID = "c5f72d6f-7ab4-4e19-8b3b-12714740efad";

/** Justificatifs communs à toutes les spécialités (TRAINER_DOC_TYPES.shared dans l'app). */
export const SHARED_TRAINER_DOC_TYPES = ["cnaps_trainer_card", "trainer_certificate"];

/** Espace formateur : null si le candidat n'est pas formateur (invitations quand même chargées). */
export async function fetchMyTrainerSpace(candidateId, email) {
  const invitationsQuery = supabase
    .from("trainer_invitations")
    .select("id, message, created_at, expires_at, training_centers(name, city)")
    .eq("email", (email ?? "").toLowerCase())
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  const [{ data: trainer, error }, { data: invitations }, { data: profile }, { data: categories }, { data: groups }] =
    await Promise.all([
      supabase
        .from("trainers")
        .select(
          "id, status, trainer_documents(id, category_code, doc_type, file_path, number, issued_at, expires_at, status, rejection_reason, created_at), trainer_category_status(category_code, status, expires_at, rejection_reason, verified_at), center_trainers(center_id, status, source, started_at, training_centers(id, name, city, logo_url))",
        )
        .eq("id", candidateId)
        .maybeSingle(),
      invitationsQuery,
      supabase
        .from("profiles")
        .select("id_verification_status, id_type, firstname, lastname")
        .eq("id", candidateId)
        .single(),
      supabase.from("training_categories").select("code, family, label"),
      supabase.from("trainer_specialty_groups").select("category_code, leader_code, label"),
    ]);
  if (error) throw error;

  const { data: applications } = trainer
    ? await supabase
        .from("trainer_job_applications")
        .select("id, status, created_at, trainer_job_offers(id, title, city, training_centers(name))")
        .eq("candidate_id", candidateId)
        .order("created_at", { ascending: false })
    : { data: [] };

  return {
    trainer,
    invitations: invitations ?? [],
    profile,
    categories: categories ?? [],
    groups: groups ?? [],
    applications: applications ?? [],
  };
}

/**
 * Une ligne par spécialité : catégories regroupées sous leur catégorie de tête
 * (SST + MAC SST…), avec le libellé du groupe.
 */
export function trainerSpecialties(statusRows = [], categories = [], groups = []) {
  const byCode = Object.fromEntries(categories.map((c) => [c.code, c]));
  const groupOf = Object.fromEntries(groups.map((g) => [g.category_code, g]));
  const seen = new Map();
  for (const row of statusRows) {
    const group = groupOf[row.category_code];
    const leader = group?.leader_code ?? row.category_code;
    if (seen.has(leader)) continue;
    const leaderRow = statusRows.find((r) => r.category_code === leader) ?? row;
    seen.set(leader, {
      code: leader,
      category: byCode[leader] ?? { code: leader, label: leader },
      label: group?.label ?? byCode[leader]?.label ?? leader,
      status: leaderRow.status,
      expires_at: leaderRow.expires_at,
      rejection_reason: leaderRow.rejection_reason,
    });
  }
  return [...seen.values()];
}

export async function becomeTrainer(candidateId) {
  const { error } = await supabase.from("trainers").insert({ id: candidateId });
  if (error) throw error;
}

export async function respondTrainerInvitation(invitationId, accept) {
  const { error } = await supabase.rpc("respond_trainer_invitation", {
    p_invitation_id: invitationId,
    p_accept: accept,
  });
  if (error) throw error;
}

export async function leaveTrainingCenter(candidateId, centerId) {
  const { error } = await supabase
    .from("center_trainers")
    .update({ status: "ended" })
    .eq("center_id", centerId)
    .eq("trainer_id", candidateId);
  if (error) throw error;
}

// ─── Justificatifs ─────────────────────────────────────────────────────────

/** Types de justificatifs (copie de TRAINER_DOC_TYPES, wesafe-app/constants/trainingRequirements.js). */
export const TRAINER_DOC_TYPES = {
  cnaps_trainer_card: {
    label: "Carte professionnelle CNAPS de formateur",
    description:
      "Carte portant la mention « formation aux activités privées de sécurité ». Valable pour toutes vos spécialités.",
    shared: true,
    needsNumber: true,
    numberDigits: 7,
    needsExpiresAt: true,
  },
  trainer_certificate: {
    label: "Attestation de formation de formateur",
    description: "Titre ou attestation de formation à la pédagogie pour adultes. Valable pour toutes vos spécialités.",
    shared: true,
    needsIssuedAt: true,
  },
  specialty_diploma: {
    label: "Diplôme ou certificat de la spécialité",
    description: "Diplôme, titre RNCP ou certificat correspondant à la formation dispensée.",
    needsIssuedAt: true,
  },
  experience_proof: {
    label: "Justificatif d'expérience professionnelle",
    description: "Attestations d'employeurs ou contrats prouvant votre expérience dans le domaine.",
  },
  ssiap_diploma: {
    label: "Diplôme SSIAP",
    description: "Diplôme SSIAP du niveau requis, accompagné de son dernier recyclage.",
    needsIssuedAt: true,
  },
  weapons_instructor: {
    label: "Monitorat armes et tir",
    description: "Qualification de moniteur pour le maniement des armes et le tir.",
    needsExpiresAt: true,
  },
  dog_instructor: {
    label: "Monitorat cynophile",
    description: "Certificat de moniteur cynophile (dont mordant le cas échéant).",
    needsIssuedAt: true,
  },
  sst_trainer: {
    label: "Certificat de formateur SST",
    description: "Certificat de formateur SST (INRS) en cours de validité.",
    needsExpiresAt: true,
  },
  prap_trainer: {
    label: "Certificat de formateur PRAP",
    description: "Certificat de formateur PRAP (INRS) en cours de validité.",
    needsExpiresAt: true,
  },
  first_aid_trainer: {
    label: "Certificat de formateur aux premiers secours",
    description: "Certificat de compétences de formateur (FPSC / FPS) et sa formation continue.",
    needsExpiresAt: true,
  },
  sst_trainer_of_trainers: {
    label: "Certificat de formateur de formateurs SST",
    description: "Certificat de formateur de formateurs SST (INRS) en cours de validité.",
    needsExpiresAt: true,
  },
};

const todayISO = () => new Date().toISOString().slice(0, 10);

/**
 * Document courant d'un type (miroir de getCurrentTrainerDocument) : en attente,
 * sinon vérifié (« expired » s'il est échu), sinon le plus récent.
 * Un justificatif commun compte pour toutes les spécialités.
 */
export function currentTrainerDoc(docs = [], type, leader = null) {
  const shared = !!TRAINER_DOC_TYPES[type]?.shared;
  const sorted = docs
    .filter((d) => d.doc_type === type && (shared ? !d.category_code : (d.category_code || null) === (leader || null)))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (!sorted.length) return null;
  const doc = sorted.find((d) => d.status === "pending") || sorted.find((d) => d.status === "verified") || sorted[0];
  if (doc.status === "verified" && doc.expires_at && doc.expires_at < todayISO()) return { ...doc, status: "expired" };
  return doc;
}

/** Erreur de saisie, ou "" si tout est bon. */
export function trainerDocError(type, { file, number, issuedAt, expiresAt }) {
  const def = TRAINER_DOC_TYPES[type];
  if (!file) return "Choisissez un fichier.";
  if (!ACCEPTED_FILE_TYPES.includes(file.type)) return "Format accepté : PDF, JPG, PNG ou WebP.";
  if (file.size > MAX_FILE_SIZE) return "Le fichier dépasse 10 Mo.";
  if (def.needsNumber) {
    if (def.numberDigits && !new RegExp(`^\\d{${def.numberDigits}}$`).test(number ?? ""))
      return `Indiquez les ${def.numberDigits} derniers chiffres de la carte.`;
    if (!def.numberDigits && !number?.trim()) return "Indiquez le numéro.";
  }
  if (def.needsIssuedAt) {
    if (!issuedAt) return "Indiquez la date d'obtention.";
    if (issuedAt > todayISO()) return "La date d'obtention ne peut pas être dans le futur.";
  }
  if (def.needsExpiresAt) {
    if (!expiresAt) return "Indiquez la date de fin de validité.";
    if (expiresAt <= todayISO()) return "La date de fin de validité doit être dans le futur.";
  }
  return "";
}

const extensionOf = (mime) => (mime === "application/pdf" ? "pdf" : mime === "image/jpeg" ? "jpg" : mime.split("/")[1]);

/**
 * Envoie un justificatif (trainers/<id>/…, ligne trainer_documents en attente).
 * `specialty` : spécialité (catégorie de tête) depuis laquelle on envoie — sa
 * demande de vérification est créée, ou relancée si elle était refusée / échue.
 * Un document encore en attente du même type est remplacé.
 */
export async function submitTrainerDocument({ trainer, name, type, specialty, file, number, issuedAt, expiresAt }) {
  const def = TRAINER_DOC_TYPES[type];
  const docCategory = def.shared ? null : specialty;
  const replacing = currentTrainerDoc(trainer.trainer_documents ?? [], type, docCategory);

  // Fichier d'abord : un échec ici laisse l'ancien envoi intact
  const prefix = docCategory ? `${docCategory}_${type}` : type;
  const path = `trainers/${trainer.id}/${prefix}_${Date.now()}.${extensionOf(file.type)}`;
  const { error: uploadError } = await supabase.storage
    .from(TRAINING_DOCUMENTS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;

  if (replacing?.status === "pending") {
    const { error } = await supabase.from("trainer_documents").delete().eq("id", replacing.id);
    if (error) {
      await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove([path]);
      throw error;
    }
    await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove([replacing.file_path]);
  }

  const { error: insertError } = await supabase.from("trainer_documents").insert({
    trainer_id: trainer.id,
    category_code: docCategory,
    doc_type: type,
    file_path: path,
    number: def.needsNumber ? number.trim() : null,
    issued_at: def.needsIssuedAt ? issuedAt : null,
    expires_at: def.needsExpiresAt ? expiresAt : null,
  });
  if (insertError) {
    await supabase.storage.from(TRAINING_DOCUMENTS_BUCKET).remove([path]);
    throw insertError;
  }

  if (specialty) {
    const row = (trainer.trainer_category_status ?? []).find((r) => r.category_code === specialty);
    const { error } = !row
      ? await supabase.from("trainer_category_status").insert({ trainer_id: trainer.id, category_code: specialty })
      : ["rejected", "expired"].includes(row.status)
        ? await supabase
            .from("trainer_category_status")
            .update({ status: "pending" })
            .eq("trainer_id", trainer.id)
            .eq("category_code", specialty)
        : { error: null };
    if (error) throw error;
  }

  // Prévenir l'équipe (non bloquant)
  await supabase
    .from("notifications")
    .insert({
      recipient_id: SUPERADMIN_ID,
      actor_id: trainer.id,
      type: "document_created",
      title: "Nouveau document formateur à vérifier",
      body: `${name || "Formateur"} — ${def.label}`,
      entity_type: "trainer",
      entity_id: trainer.id,
    })
    .then(({ error }) => error && console.warn("Notification admin non envoyée :", error));
}

/** Spécialités proposables, une par groupe (catégorie de tête + libellé du groupe), par famille. */
export function specialtyOptions(categories = [], groups = []) {
  const groupOf = Object.fromEntries(groups.map((g) => [g.category_code, g]));
  const byCode = Object.fromEntries(categories.map((c) => [c.code, c]));
  const seen = new Set();
  const out = [];
  for (const c of categories) {
    const g = groupOf[c.code];
    const code = g?.leader_code ?? c.code;
    if (seen.has(code)) continue;
    seen.add(code);
    const leader = byCode[code] ?? c;
    out.push({ code, family: leader.family, label: g?.label ?? leader.label, category: leader });
  }
  return out;
}

// ─── Offres de formateur ───────────────────────────────────────────────────

export async function fetchTrainerOffers(candidateId) {
  const [offers, apps] = await Promise.all([
    supabase
      .from("trainer_job_offers")
      .select(
        "id, title, category_codes, contract_type, pay, location_type, city, published_at, training_centers(name, city, logo_url, subscription_status)",
      )
      .eq("status", "published")
      .order("published_at", { ascending: false }),
    supabase
      .from("trainer_job_applications")
      .select("id, offer_id, status, created_at")
      .eq("candidate_id", candidateId)
      .order("created_at", { ascending: false }),
  ]);
  if (offers.error) throw offers.error;
  if (apps.error) throw apps.error;
  return { offers: offers.data ?? [], applications: apps.data ?? [] };
}

/** Offre (null si introuvable) et dernière candidature du candidat. */
export async function fetchTrainerOffer(candidateId, offerId) {
  const { data: offer, error } = await supabase
    .from("trainer_job_offers")
    .select("*, training_centers(id, name, city, website, logo_url, subscription_status)")
    .eq("id", offerId)
    .maybeSingle();
  if (error) throw error;
  if (!offer) return { offer: null, application: null };
  const { data: mine } = await supabase
    .from("trainer_job_applications")
    .select("id, status, created_at")
    .eq("offer_id", offerId)
    .eq("candidate_id", candidateId)
    .order("created_at", { ascending: false })
    .limit(1);
  return { offer, application: mine?.[0] ?? null };
}

export const TRAINER_APPLICATION_MESSAGE_MAX = 1500;
export const isTrainerApplicationActive = (a) => a?.status === "applied" || a?.status === "selected";

export async function applyToTrainerOffer({ candidateId, offerId, message }) {
  const { error } = await supabase
    .from("trainer_job_applications")
    .insert({ offer_id: offerId, candidate_id: candidateId, message: message?.trim() || null });
  if (error) throw error;
}

export function trainerApplyErrorMessage(e) {
  if (e?.code === "23505") return "Vous avez déjà postulé à cette offre.";
  if (e?.code === "P0001") return e.message || "Cette offre n'est plus ouverte.";
  return "La candidature n'a pas pu être envoyée. Réessayez.";
}

export async function withdrawTrainerApplication(applicationId) {
  const { data, error } = await supabase
    .from("trainer_job_applications")
    .update({ status: "withdrawn" })
    .eq("id", applicationId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Retrait refusé.");
}
