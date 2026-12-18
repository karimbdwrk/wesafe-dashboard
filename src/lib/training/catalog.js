/**
 * Catalogue d'un centre : formations, sessions, réservations, formateurs et
 * offres de recrutement. Miroir de wesafe-app/constants/trainingCatalog.js et
 * des règles de trainingRequirements.js (garder alignés). Les contraintes
 * (limites d'abonnement, transitions de statut, places) sont appliquées en base.
 */
import { toast } from "sonner";

import { supabase } from "@/lib/supabase/supabaseClient";

// ─── Badges ────────────────────────────────────────────────────────────────

const TONE_CLASS = {
  success: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  warning: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  danger: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  muted: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300",
};

/** { code: { tone, label } } → table pour StatusBadge ({ label, className }). */
const badges = (map) =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, className: TONE_CLASS[v.tone] }]));

export const toneClass = (tone) => TONE_CLASS[tone] ?? TONE_CLASS.muted;

// ─── Formations et sessions ────────────────────────────────────────────────

export const TRAINING_STATUS = badges({
  draft: { tone: "muted", label: "Brouillon" },
  published: { tone: "success", label: "Publiée" },
  archived: { tone: "muted", label: "Archivée" },
});

export const LOCATION_TYPES = [
  { key: "onsite", label: "Sur place" },
  { key: "remote", label: "À distance" },
  { key: "hybrid", label: "Mixte" },
];
export const locationLabel = (key) => LOCATION_TYPES.find((l) => l.key === key)?.label ?? "";

/** Financements acceptés, à titre informatif (le paiement se fait au centre). */
export const FUNDING_OPTIONS = [
  { code: "cpf", badge: "CPF", label: "Compte personnel de formation" },
  { code: "france_travail", badge: "FT", label: "France Travail" },
  { code: "opco", badge: "OPCO", label: "OPCO (employeur)" },
  { code: "self", badge: "€", label: "Autofinancement" },
];

export const SESSION_STATUS = badges({
  scheduled: { tone: "info", label: "Programmée" },
  cancelled: { tone: "danger", label: "Annulée" },
  completed: { tone: "muted", label: "Terminée" },
  past: { tone: "muted", label: "Passée" },
});

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const tomorrowISO = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Statut affiché d'une session : une session programmée terminée est « passée ». */
export const sessionDisplayStatus = (s) => (s.status === "scheduled" && s.end_date < todayISO() ? "past" : s.status);

/** 125000 → « 1 250 € » ; null → « » */
export const formatPrice = (cents) =>
  cents == null
    ? ""
    : `${(cents / 100).toLocaleString("fr-FR", {
        minimumFractionDigits: cents % 100 ? 2 : 0,
        maximumFractionDigits: 2,
      })} €`;

/** « 12 janv. 2027 » ou « 12 – 16 janv. 2027 » / « 28 janv. – 3 févr. 2027 » */
export function formatSessionDates(start, end) {
  if (!start) return "";
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end || start}T00:00:00`);
  const full = { day: "numeric", month: "short", year: "numeric" };
  if (start === (end || start)) return s.toLocaleDateString("fr-FR", full);
  const sameYear = s.getFullYear() === e.getFullYear();
  const sameMonth = sameYear && s.getMonth() === e.getMonth();
  const startPart = s.toLocaleDateString(
    "fr-FR",
    sameMonth ? { day: "numeric" } : sameYear ? { day: "numeric", month: "short" } : full,
  );
  return `${startPart} – ${e.toLocaleDateString("fr-FR", full)}`;
}

/** Sessions programmées à venir (ou en cours), triées par date. */
export const upcomingSessions = (sessions = []) =>
  sessions
    .filter((s) => s.status === "scheduled" && s.end_date >= todayISO())
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

/** Saisie française « 1 250,50 » → centimes ; "" → null ; invalide → NaN. */
export function parsePriceCents(input) {
  const v = String(input ?? "")
    .replace(/\s/g, "")
    .replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : Number.NaN;
}

/** Saisie « 35 » ou « 10,5 » → nombre d'heures ; "" → null ; invalide → NaN. */
export function parseHours(input) {
  const v = String(input ?? "")
    .trim()
    .replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : Number.NaN;
}

/**
 * Visibilité d'une formation pour le centre, à partir de son statut et de
 * center_training_visibility() (null si inconnu).
 */
export function trainingVisibility(training, visibility) {
  if (training.status === "draft") {
    return { tone: "muted", label: "Brouillon", message: "Visible uniquement par votre centre." };
  }
  if (training.status === "archived") {
    return { tone: "muted", label: "Archivée", message: "Retirée du catalogue." };
  }
  if (!visibility || visibility.publishable) {
    return { tone: "success", label: "En ligne", message: "Visible par les candidats." };
  }
  if (!visibility.center_verified) {
    return {
      tone: "warning",
      label: "Non visible",
      message: "Publiée, mais invisible tant que votre centre n'est pas vérifié.",
    };
  }
  const count = visibility.blocking_trainers?.length || 0;
  return {
    tone: "warning",
    label: "Non visible",
    message:
      count > 1
        ? `Publiée, mais invisible : ${count} formateurs assignés ne sont pas vérifiés pour cette formation.`
        : "Publiée, mais invisible : un formateur assigné n'est pas vérifié pour cette formation.",
  };
}

// ─── Catégories et documents exigés des formateurs ─────────────────────────

export const TRAINING_FAMILIES = [
  { code: "cnaps_surveillance", label: "Surveillance et gardiennage" },
  { code: "cnaps_armed", label: "Agents armés" },
  { code: "cnaps_specialties", label: "Spécialités CNAPS" },
  { code: "cnaps_other", label: "Autres activités CNAPS" },
  { code: "fire_safety", label: "Sécurité incendie" },
  { code: "first_aid", label: "Secourisme" },
  { code: "other", label: "Autres formations" },
];

/** Catégories actives, triées comme dans l'app. */
export async function fetchCategories() {
  const { data, error } = await supabase
    .from("training_categories")
    .select("code, family, label")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

const REQUIREMENTS_BY_FAMILY = {
  cnaps_surveillance: ["cnaps_trainer_card", "trainer_certificate", "experience_proof"],
  cnaps_armed: ["cnaps_trainer_card", "weapons_instructor", "experience_proof"],
  cnaps_specialties: ["cnaps_trainer_card", "specialty_diploma", "experience_proof"],
  cnaps_other: ["cnaps_trainer_card", "specialty_diploma", "experience_proof"],
  fire_safety: ["ssiap_diploma", "trainer_certificate", "experience_proof"],
  first_aid: ["first_aid_trainer"],
  other: ["specialty_diploma", "trainer_certificate"],
};

const REQUIREMENTS_BY_CATEGORY = {
  dog_handler: ["cnaps_trainer_card", "dog_instructor", "experience_proof"],
  sst: ["sst_trainer"],
  mac_sst: ["sst_trainer"],
  prap: ["prap_trainer"],
  sst_trainer_of_trainers: ["sst_trainer_of_trainers"],
};

/** Documents exigés d'un formateur pour une catégorie ({ code, family }), pièce d'identité en plus. */
export const trainerRequirements = (category) =>
  category ? REQUIREMENTS_BY_CATEGORY[category.code] || REQUIREMENTS_BY_FAMILY[category.family] || [] : [];

/** Spécialités vérifiées et non échues d'un formateur (rows trainer_category_status). */
export const verifiedCategoryCodes = (rows = []) =>
  rows
    .filter((r) => r.status === "verified" && (!r.expires_at || r.expires_at >= todayISO()))
    .map((r) => r.category_code);

// ─── Réservations ──────────────────────────────────────────────────────────

export const BOOKING_STATUS = badges({
  pending: { tone: "warning", label: "En attente" },
  confirmed: { tone: "success", label: "Confirmée" },
  rejected: { tone: "danger", label: "Non retenue" },
  cancelled: { tone: "muted", label: "Annulée" },
});

/**
 * Règlement d'une inscription (training_bookings.payment_status), renseigné par le centre :
 * suivi déclaratif, aucun paiement ne passe par le site (migration 20270112090000 de l'app).
 */
export const PAYMENT_STATUS = badges({
  unpaid: { tone: "muted", label: "À régler" },
  funding_pending: { tone: "warning", label: "Financement en cours" },
  funding_refused: { tone: "danger", label: "Financement refusé" },
  partially_paid: { tone: "info", label: "Partiellement réglé" },
  paid: { tone: "success", label: "Payé" },
  funded: { tone: "success", label: "Financé" },
});

/** Statuts qui concernent un financeur (« Financeur » plutôt que « Réglé par »). */
export const FUNDING_PAYMENT_STATUSES = ["funding_pending", "funding_refused", "funded"];

/** Moyen de règlement / financeur : `label` côté centre, `candidateLabel` côté candidat. */
export const PAYMENT_METHODS = [
  { code: "self", label: "Le candidat (autofinancement)", candidateLabel: "Vous-même" },
  { code: "cpf", label: "CPF", candidateLabel: "CPF" },
  { code: "france_travail", label: "France Travail", candidateLabel: "France Travail" },
  { code: "opco", label: "OPCO", candidateLabel: "OPCO" },
  { code: "employer", label: "Employeur du candidat", candidateLabel: "Votre employeur" },
  { code: "region", label: "Région / collectivité", candidateLabel: "Région / collectivité" },
  { code: "other", label: "Autre financeur", candidateLabel: "Autre financeur" },
];

export const paymentMethodLabel = (code, { candidate = false } = {}) => {
  const m = PAYMENT_METHODS.find((x) => x.code === code);
  if (!m) return null;
  return candidate ? m.candidateLabel : m.label;
};

export const paymentMethodCaption = (status) => (FUNDING_PAYMENT_STATUSES.includes(status) ? "Financeur" : "Réglé par");

export const seatsLeft = (s) => Math.max((s?.capacity || 0) - (s?.seats_taken || 0), 0);

// ─── Recrutement de formateurs ─────────────────────────────────────────────

export const TRAINER_CONTRACT_TYPES = [
  { key: "freelance", label: "Indépendant" },
  { key: "vacation", label: "Vacations" },
  { key: "cdd", label: "CDD" },
  { key: "cdi", label: "CDI" },
];
export const contractLabel = (key) => TRAINER_CONTRACT_TYPES.find((c) => c.key === key)?.label ?? "";

export const JOB_OFFER_STATUS = badges({
  draft: { tone: "muted", label: "Brouillon" },
  published: { tone: "success", label: "Publiée" },
  closed: { tone: "muted", label: "Clôturée" },
});

export const TRAINER_APPLICATION_STATUS = badges({
  applied: { tone: "warning", label: "En attente" },
  selected: { tone: "success", label: "Retenue" },
  rejected: { tone: "danger", label: "Non retenue" },
  withdrawn: { tone: "muted", label: "Retirée" },
});

// ─── Erreurs ───────────────────────────────────────────────────────────────

/**
 * Toast d'erreur : limite d'abonnement (trigger « Limite de votre abonnement : … »)
 * avec un lien vers les offres, message métier de la base (P0001), sinon `fallback`.
 */
export function toastError(error, fallback = "La modification a échoué.") {
  const message = error?.message ?? "";
  if (message.startsWith("Limite de votre abonnement")) {
    toast.error("Limite de votre abonnement atteinte", {
      description: message.replace(/^Limite de votre abonnement : /, ""),
      action: { label: "Voir les offres", onClick: () => window.location.assign("/dashboard/abonnement-centre") },
    });
    return;
  }
  toast.error(error?.code === "P0001" && message ? message : fallback);
}

/** Identifiant du compte connecté (centre). */
export async function currentUserId() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** « Prénom Nom » d'un profil (jointure profiles). */
export const personName = (profile) => [profile?.firstname, profile?.lastname].filter(Boolean).join(" ") || "Formateur";

/**
 * Formations pour entrer dans le métier (profil « Je débute dans la sécurité »).
 * Copie de BEGINNER_TRAINING_CATEGORIES dans wesafe-app/utils/profileCompletion.js.
 */
export const BEGINNER_TRAINING_CATEGORIES = [
  {
    code: "tfp_aps",
    label: "Agent de sécurité (APS)",
    description: "La formation de base pour obtenir la carte professionnelle d'agent.",
  },
  {
    code: "ssiap_1",
    label: "Agent incendie (SSIAP 1)",
    description: "Sécurité incendie et assistance aux personnes dans les ERP et IGH.",
  },
  {
    code: "sst",
    label: "Secourisme (SST)",
    description: "Sauveteur secouriste du travail, demandé sur la plupart des postes.",
  },
];
