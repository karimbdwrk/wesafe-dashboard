import { departements } from "@/constants/departements";
import { slugify } from "@/lib/job-filters";
import { pageMetadata } from "@/lib/seo";

/**
 * Pages d'atterrissage des formations (SEO) : /formation/<type>,
 * /formation/<département> et /formation/<type>/<département>. Contenu calculé
 * à partir du catalogue public (fetchPublicTrainings : formations publiables
 * avec une session ouverte) : aucune colonne en base.
 *
 * « /formation » au singulier : /formations et /formations/* sont des liens
 * universels ouverts par l'app (wesafe-app/app/+native-intent.tsx).
 */

/**
 * Types de formation (training_categories.code) : slug d'URL, nom court pour
 * les titres et, pour les principales, une présentation factuelle. Un code
 * absent de la liste prend son code en slug et son libellé en base.
 */
const TYPES = {
  tfp_aps: {
    slug: "tfp-aps",
    name: "TFP APS (agent de sécurité)",
    about:
      "Le TFP APS (titre à finalité professionnelle d'agent de prévention et de sécurité) est la formation exigée pour obtenir la carte professionnelle du CNAPS et travailler comme agent de sécurité.",
  },
  mac_aps: {
    slug: "mac-aps",
    name: "MAC APS",
    about:
      "Le MAC APS (maintien et actualisation des compétences) est exigé pour renouveler la carte professionnelle d'agent de sécurité, valable cinq ans.",
  },
  aps_modules: { slug: "modules-aps", name: "modules complémentaires APS" },
  armed_cat_d: { slug: "agent-arme-categorie-d", name: "agent armé (catégorie D)" },
  armed_firearms: { slug: "agent-arme-armes-a-feu", name: "agent armé (armes à feu)" },
  dog_handler: { slug: "agent-cynophile", name: "agent cynophile" },
  explosive_detection: { slug: "detection-explosifs", name: "détection d'explosifs" },
  video_protection: { slug: "videoprotection", name: "vidéoprotection (OVP)" },
  remote_monitoring: { slug: "telesurveillance", name: "télésurveillance" },
  airport_security: { slug: "surete-aeroportuaire", name: "sûreté aéroportuaire" },
  close_protection: { slug: "protection-rapprochee", name: "protection rapprochée" },
  private_investigation: { slug: "recherches-privees", name: "recherches privées" },
  cash_transport: { slug: "transport-de-fonds", name: "transport de fonds" },
  security_managers: { slug: "dirigeant-entreprise-securite", name: "dirigeant d'entreprise de sécurité" },
  astp: { slug: "astp", name: "ASTP" },
  ssiap_1: {
    slug: "ssiap-1",
    name: "SSIAP 1",
    about:
      "Le SSIAP 1 forme les agents de sécurité incendie des établissements recevant du public et des immeubles de grande hauteur. Il faut être titulaire du SST, ou du PSC1 depuis moins de deux ans, pour y entrer.",
  },
  ssiap_2: {
    slug: "ssiap-2",
    name: "SSIAP 2",
    about: "Le SSIAP 2 forme aux fonctions de chef d'équipe de sécurité incendie.",
  },
  ssiap_3: {
    slug: "ssiap-3",
    name: "SSIAP 3",
    about: "Le SSIAP 3 forme aux fonctions de chef de service de sécurité incendie.",
  },
  fire_basics: { slug: "epi-esi-evacuation", name: "EPI, ESI et évacuation" },
  sst: {
    slug: "sst",
    name: "SST (sauveteur secouriste du travail)",
    about:
      "Le SST forme aux gestes de premiers secours sur le lieu de travail. Il est demandé sur la plupart des postes de sécurité ; le certificat se maintient par un MAC SST tous les 24 mois.",
  },
  mac_sst: { slug: "mac-sst", name: "MAC SST" },
  prap: { slug: "prap", name: "PRAP" },
  psc1: { slug: "psc1", name: "PSC1" },
  pse1: { slug: "pse1", name: "PSE1" },
  pse2: { slug: "pse2", name: "PSE2" },
  sst_trainer_of_trainers: { slug: "formateur-de-formateurs-sst", name: "formateur de formateurs SST" },
  electrical_clearance: { slug: "habilitation-electrique", name: "habilitation électrique" },
  work_at_height: { slug: "travail-en-hauteur", name: "travail en hauteur" },
  atex: { slug: "atex", name: "ATEX" },
  chemical_risk: { slug: "risque-chimique", name: "risque chimique" },
  mediation: { slug: "mediation", name: "médiation" },
  asvp: { slug: "asvp", name: "ASVP" },
};

/** Catégorie (training_categories) → { code, slug, name, label, about }. */
export function trainingType(category) {
  const known = TYPES[category.code];
  return {
    code: category.code,
    slug: known?.slug ?? slugify(category.code),
    name: known?.name ?? category.label,
    label: category.label,
    about: known?.about ?? null,
  };
}

/** Slug d'URL d'une catégorie de formation (sans lecture en base). */
export const trainingTypeSlug = (code) => TYPES[code]?.slug ?? slugify(code);

/** Page /formation/<type> d'une catégorie et son nom court (sans lecture en base). */
export const trainingTypeLink = (code) => ({
  path: `/formation/${trainingTypeSlug(code)}`,
  name: TYPES[code]?.name ?? code,
});

/** « agent cynophile » → « Agent cynophile » (fil d'Ariane, sur-titres). */
export const capitalize = (text) => (text ? text[0].toUpperCase() + text.slice(1) : text);

export const DEPARTMENTS = departements.map((d) => ({
  code: d.code,
  name: d.nom,
  slug: `${slugify(d.nom)}-${d.code.toLowerCase()}`,
  label: `${d.nom} (${d.code})`,
}));

const departmentBySlug = new Map(DEPARTMENTS.map((d) => [d.slug, d]));
const departmentByCode = new Map(DEPARTMENTS.map((d) => [d.code, d]));
export const departmentOfTraining = (t) => departmentByCode.get(t?.department_code) ?? null;

/** /formation/<type>, /formation/<département>, /formation/<type>/<département> */
export function trainingLandingPath({ type, department }) {
  return `/formation/${[type?.slug, department?.slug].filter(Boolean).join("/")}`;
}

/**
 * Page demandée → { type, department }, null si un segment est inconnu (404).
 * `categories` : catégories actives (fetchPublicCategories).
 */
export function resolveTrainingLanding(segment, departmentSlug, categories) {
  const types = categories.map(trainingType);
  const type = types.find((t) => t.slug === segment) ?? null;
  if (departmentSlug !== undefined) {
    const department = departmentBySlug.get(departmentSlug) ?? null;
    return type && department ? { type, department } : null;
  }
  const department = type ? null : (departmentBySlug.get(segment) ?? null);
  return type || department ? { type, department } : null;
}

export function trainingLandingTrainings(trainings, { type, department }) {
  return trainings.filter(
    (t) => (!type || t.category_code === type.code) && (!department || t.department_code === department.code),
  );
}

export function trainingLandingTitle({ type, department }) {
  if (type && department) return `Formation ${type.name} – ${department.label}`;
  if (type) return `Formation ${type.name}`;
  return `Formations en sécurité privée – ${department.label}`;
}

export function trainingLandingCrumbs({ type, department }) {
  const crumbs = [
    { name: "Accueil", path: "/" },
    { name: "Formations", path: "/formations" },
  ];
  if (type) crumbs.push({ name: capitalize(type.name), path: trainingLandingPath({ type }) });
  if (department) crumbs.push({ name: department.label, path: trainingLandingPath({ type, department }) });
  return crumbs;
}

/** Filtres de /formations (catégorie et/ou département) → page équivalente (canonical). */
export function landingForTrainingFilters({ category, department }, categories) {
  if (!category && !department) return null;
  const cat = category ? categories.find((c) => c.code === category) : null;
  const dep = department ? departmentByCode.get(department) : null;
  if ((category && !cat) || (department && !dep)) return null;
  return trainingLandingPath({ type: cat ? trainingType(cat) : null, department: dep });
}

/**
 * Chiffres : formations, sessions ouvertes, prochaine session, prix, financements,
 * villes, centres (vérifiés : seuls visibles dans le catalogue public).
 */
export function trainingLandingStats(trainings) {
  const cities = new Map();
  const centers = new Map();
  const funding = new Set();
  const prices = [];
  let sessions = 0;
  let next = null;
  for (const t of trainings) {
    sessions += t.openSessions.length;
    const first = t.openSessions[0]?.start_date;
    if (first && (!next || first < next)) next = first;
    if (t.price_cents > 0) prices.push(t.price_cents);
    for (const f of t.funding_options ?? []) funding.add(f);
    const city = t.location_type === "remote" ? null : (t.city || t.training_centers?.city)?.trim();
    if (city) cities.set(city, (cities.get(city) ?? 0) + 1);
    const center = t.training_centers;
    if (center?.id) {
      const entry = centers.get(center.id) ?? { ...center, trainings: 0 };
      entry.trainings += 1;
      centers.set(center.id, entry);
    }
  }
  return {
    count: trainings.length,
    sessions,
    next,
    remote: trainings.filter((t) => t.location_type === "remote").length,
    price: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
    funding: [...funding],
    cities: [...cities].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([name, n]) => ({ name, n })),
    centers: [...centers.values()].sort((a, b) => b.trainings - a.trainings || a.name.localeCompare(b.name, "fr")),
  };
}

/** Pages ayant au moins une formation (sitemap, generateStaticParams, liens croisés). */
export function liveTrainingLandings(trainings, categories) {
  const typeOf = new Map(categories.map((c) => [c.code, trainingType(c)]));
  const pages = new Map();
  const add = (type, department, training) => {
    const path = trainingLandingPath({ type, department });
    const page = pages.get(path) ?? { path, type, department, trainings: [] };
    page.trainings.push(training);
    pages.set(path, page);
  };
  for (const t of trainings) {
    const type = typeOf.get(t.category_code) ?? null;
    const department = departmentOfTraining(t);
    if (type) add(type, null, t);
    if (department) add(null, department, t);
    if (type && department) add(type, department, t);
  }
  return [...pages.values()];
}

export function trainingLandingDescription({ type, department }, trainings) {
  const what = type ? `Formation ${type.name}` : "Formations en sécurité privée";
  const where = department ? ` – ${department.label}` : " partout en France";
  if (!trainings.length)
    return `${what}${where} : sessions proposées par des centres de formation vérifiés par WeSafe, réservation gratuite dans l'app.`;
  const { count, sessions, centers } = trainingLandingStats(trainings);
  return `${what}${where} : ${count} formation${count > 1 ? "s" : ""} et ${sessions} session${sessions > 1 ? "s" : ""} ouverte${sessions > 1 ? "s" : ""} chez ${centers.length} centre${centers.length > 1 ? "s" : ""} vérifié${centers.length > 1 ? "s" : ""}. Prix, dates, financements : réservez dans l'app WeSafe.`;
}

export function trainingLandingMetadata(landing, trainings) {
  const title = trainingLandingTitle(landing);
  return pageMetadata({
    title,
    absolute: `${title} | WeSafe`.length > 60,
    description: trainingLandingDescription(landing, trainings),
    path: trainingLandingPath(landing),
    noindex: trainings.length === 0,
  });
}
