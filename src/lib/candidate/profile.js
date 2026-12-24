/**
 * Profil et CV du candidat, modifiables sur le site comme dans l'app
 * (wesafe-app/app/updateprofile.jsx et curriculumvitae.jsx) : mêmes colonnes, mêmes formats.
 */
import { DRIVING_LICENSES } from "@/constants/drivinglicences";
import { languages as LANGUAGES } from "@/constants/languages";
import { supabase } from "@/lib/supabase/supabaseClient";

export const GENDER_OPTIONS = [
  { label: "Homme", value: "male" },
  { label: "Femme", value: "female" },
  { label: "Autre", value: "other" },
];

/** Permis groupés par catégorie, enregistrés par sigle (« B »). */
export const DRIVING_LICENSE_OPTIONS = Object.values(DRIVING_LICENSES).map((dl) => ({
  value: dl.acronym,
  label: dl.acronym,
  title: dl.name,
}));

/** Langues parlées, enregistrées par code (« FR »). */
export const LANGUAGE_OPTIONS = LANGUAGES.map((l) => ({ value: l.code, label: l.name }));

/** Liste enregistrée en JSON (app) ou, sur les anciens profils, en texte séparé par des virgules. */
export function parseList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* texte libre : découpé ci-dessous */
  }
  return String(raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Langues : codes conservés, anciens noms (« Français ») ramenés à leur code. */
export const parseLanguages = (raw) =>
  parseList(raw).map((v) => LANGUAGES.find((l) => l.code === v.toUpperCase() || l.name === v)?.code ?? v);

/** Permis : sigles en majuscules. */
export const parseDrivingLicenses = (raw) => parseList(raw).map((v) => v.toUpperCase());

/** Numéro enregistré (« +33612345678 » ou « 0612345678 ») → saisie nationale. */
export function phoneToInput(phone) {
  const raw = String(phone ?? "");
  if (raw.startsWith("+33")) return `0${raw.slice(3).replace(/\D/g, "")}`;
  return raw.replace(/\D/g, "");
}

/** Saisie nationale → format de l'app (« +33612345678 »), null si vide. */
export const phoneToDb = (digits) => (digits ? `+33${digits.replace(/^0/, "")}` : null);

export async function fetchMyEditableProfile(candidateId) {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, firstname, lastname, gender, birthday, phone, phone_status, street, postcode, city, department, department_code, region, region_code, latitude, longitude, former_soldier, is_beginner, driving_licenses, languages, height, weight",
    )
    .eq("id", candidateId)
    .single();
  if (error) throw error;
  return data;
}

/** Vrai si le mobile est déjà utilisé par un autre profil (même contrôle que l'app). */
export async function isPhoneTaken(candidateId, digits) {
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("phone", phoneToDb(digits))
    .neq("id", candidateId)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

export async function updateMyProfile(candidateId, payload) {
  const { error } = await supabase.from("profiles").update(payload).eq("id", candidateId);
  if (error) throw error;
}

// ─── CV (table experiences) ────────────────────────────────────────────────

export async function fetchMyExperiences(candidateId) {
  const { data, error } = await supabase
    .from("experiences")
    .select("id, title, company, location, description, start_date, end_date, category")
    .eq("profile_id", candidateId)
    .order("start_date", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function saveExperience(candidateId, id, values) {
  const row = {
    profile_id: candidateId,
    title: values.title.trim(),
    company: values.company.trim() || null,
    location: values.location.trim() || null,
    description: values.description.trim() || null,
    start_date: values.start_date,
    end_date: values.end_date || null,
    category: values.category,
  };
  const { error } = id
    ? await supabase.from("experiences").update(row).eq("id", id)
    : await supabase.from("experiences").insert(row);
  if (error) throw error;
}

export async function deleteExperience(id) {
  const { error } = await supabase.from("experiences").delete().eq("id", id);
  if (error) throw error;
}

/** Durée lisible entre deux dates (fin absente = aujourd'hui), comme l'app. */
export function formatDuration(start, end) {
  if (!start) return "";
  const s = new Date(start);
  const e = end ? new Date(end) : new Date();
  let months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth()) + 1;
  if (months < 1) months = 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years} an${years > 1 ? "s" : ""}` : null, rest ? `${rest} mois` : null].filter(Boolean).join(" ");
}

/** « mars 2024 » */
export const formatMonth = (date) =>
  date ? new Date(date).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : "";

// ─── Inscription (miroir de wesafe-app/app/createprofile.jsx) ──────────────

/**
 * Crée le profil candidat du compte connecté (statut « pending »), puis envoie
 * l'email de bienvenue (non bloquant). Mêmes colonnes que l'app ; permis et
 * langues en JSON comme updateprofile.jsx.
 */
export async function createMyCandidateProfile({ userId, email, form, address }) {
  const phoneDigits = form.phone.replace(/\D/g, "");
  const payload = {
    id: userId,
    email,
    firstname: form.firstname.trim(),
    lastname: form.lastname.trim(),
    gender: form.gender || null,
    birthday: form.birthday || null,
    phone: phoneDigits ? phoneToDb(phoneDigits) : null,
    street: address?.street ?? null,
    postcode: address?.postcode ?? null,
    city: address?.city ?? null,
    department: address?.department ?? null,
    department_code: address?.department_code ?? null,
    region: address?.region ?? null,
    region_code: address?.region_code ?? null,
    latitude: address?.latitude ?? null,
    longitude: address?.longitude ?? null,
    height: form.height ? Number(form.height.replace(",", ".")) : null,
    weight: form.weight ? Number(form.weight.replace(",", ".")) : null,
    driving_licenses: form.driving_licenses.length ? JSON.stringify(form.driving_licenses) : null,
    languages: form.languages.length ? JSON.stringify(form.languages) : null,
    is_beginner: form.is_beginner,
    profile_status: "pending",
  };
  const { error } = await supabase.from("profiles").insert(payload);
  if (error) throw error;
  await supabase.functions
    .invoke("send-candidate-welcome-email", { body: { firstName: payload.firstname, candidateEmail: email } })
    .catch((e) => console.warn("Email de bienvenue non envoyé :", e));
}
