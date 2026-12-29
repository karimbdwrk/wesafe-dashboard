/**
 * Profil et CV du candidat, modifiables sur le site comme dans l'app
 * (wesafe-app/app/updateprofile.jsx et curriculumvitae.jsx) : mêmes colonnes, mêmes formats.
 */
import { DRIVING_LICENSES } from "@/constants/drivinglicences";
import { languages as LANGUAGES } from "@/constants/languages";
import { LOGO_EVENT } from "@/lib/supabase/logo";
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

/** Nombre de mois → « 2 ans 3 mois ». */
export function formatMonths(months) {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years} an${years > 1 ? "s" : ""}` : null, rest ? `${rest} mois` : null].filter(Boolean).join(" ");
}

/** Index de mois d'une date (fin absente = mois courant). */
const monthIndex = (date) => {
  const d = date ? new Date(date) : new Date();
  return d.getFullYear() * 12 + d.getMonth();
};

/** Durée lisible entre deux dates (fin absente = aujourd'hui), comme l'app. */
export function formatDuration(start, end) {
  if (!start) return "";
  return formatMonths(Math.max(1, monthIndex(end) - monthIndex(start) + 1));
}

/** Expérience totale en mois : les périodes qui se chevauchent ne comptent qu'une fois. */
export function totalExperienceMonths(experiences) {
  const months = new Set();
  for (const exp of experiences) {
    if (!exp.start_date) continue;
    const from = monthIndex(exp.start_date);
    const to = Math.max(from, monthIndex(exp.end_date));
    for (let m = from; m <= to; m += 1) months.add(m);
  }
  return months.size;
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
    recycling_alerts: form.recycling_alerts !== false,
    profile_status: "pending",
  };
  const { error } = await supabase.from("profiles").insert(payload);
  if (error) throw error;
  await supabase.functions
    .invoke("send-candidate-welcome-email", { body: { firstName: payload.firstname, candidateEmail: email } })
    .catch((e) => console.warn("Email de bienvenue non envoyé :", e));
}

// ─── Photo de profil ───────────────────────────────────────────────────────

/** Bucket public des photos de profil, comme dans l'app (AvatarUploader.jsx). */
const AVATAR_BUCKET = "avatars";
const AVATAR_SIZE = 800;

/** Recadre une image au centre en carré 800 × 800 (JPEG), comme l'app. */
async function squareAvatar(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("unsupported_image"));
      image.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      AVATAR_SIZE,
      AVATAR_SIZE,
    );
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("unsupported_image");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Envoie la photo de profil dans `avatars/<id>/avatar_<horodatage>.jpg` (nom
 * unique : pas de cache périmé) puis l'enregistre dans `profiles.avatar_url`.
 * La barre latérale se met à jour via LOGO_EVENT.
 */
export async function uploadMyAvatar(candidateId, file) {
  const blob = await squareAvatar(file);
  const path = `${candidateId}/avatar_${Date.now()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
  if (uploadError) throw uploadError;
  const {
    data: { publicUrl },
  } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  const { error } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", candidateId);
  if (error) throw error;
  window.dispatchEvent(new CustomEvent(LOGO_EVENT, { detail: publicUrl }));
  return publicUrl;
}

// ─── Dossier ───────────────────────────────────────────────────────────────

/**
 * Ce qu'il reste à fournir, avec les mêmes règles que les relances
 * automatiques (onboarding_missing_items, migration 20270119090000 de l'app).
 * `state` : missing | rejected ; `where` : page où le compléter (null = app).
 */
export function candidateChecklist(profile, documents) {
  const items = [
    { key: "avatar", label: "Photo de profil", done: !!profile.avatar_url, where: "avatar" },
    {
      key: "identity",
      label: "Prénom, nom et date de naissance",
      done: !!(profile.firstname && profile.lastname && profile.birthday),
      where: "/dashboard/candidat/profil/modifier",
    },
    { key: "phone", label: "Numéro de mobile", done: !!profile.phone, where: "/dashboard/candidat/profil/modifier" },
    { key: "city", label: "Adresse", done: !!profile.city, where: "/dashboard/candidat/profil/modifier" },
    { key: "signature", label: "Signature manuscrite", done: !!profile.signature_url, where: null },
    {
      key: "id_doc",
      label: "Pièce d'identité",
      done: ["pending", "verified"].includes(profile.id_verification_status),
      rejected: profile.id_verification_status === "rejected",
      where: "/dashboard/candidat/documents",
    },
    {
      key: "social_security",
      label: "Numéro de sécurité sociale",
      done: ["pending", "verified"].includes(profile.social_security_verification_status),
      rejected: profile.social_security_verification_status === "rejected",
      where: "/dashboard/candidat/documents",
    },
  ];
  // Débutant : pas de document professionnel à fournir
  if (!profile.is_beginner) {
    const all = [...documents.cnaps, ...documents.diplomas, ...documents.certifications];
    items.push({
      key: "pro_doc",
      label: "Diplôme ou carte CNAPS",
      done: all.some((d) => ["pending", "verified"].includes(d.status)),
      rejected: all.some((d) => d.status === "rejected"),
      where: "/dashboard/candidat/documents",
    });
  }
  return items;
}
