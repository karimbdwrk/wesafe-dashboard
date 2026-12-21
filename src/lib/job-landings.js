import { regions } from "@/constants/regions";
import { slugify } from "@/lib/job-filters";
import { pageMetadata } from "@/lib/seo";

/**
 * Pages d'atterrissage des offres (SEO) : /offres/<métier>, /offres/<région>
 * et /offres/<métier>/<région>. Contenu calculé à partir des offres en ligne
 * (getPublishedJobs) : aucune colonne en base.
 *
 * Les offres gardent /jobs/<uuid> (liens ouverts par l'app) ; /offres/… ne
 * sont pas des liens universels de l'app.
 */

/**
 * Métiers publiés : `categories` = valeurs de jobs.category rattachées (y
 * compris d'anciens métiers retirés du formulaire, rangés sous le métier dont
 * ils relèvent), `training` = catégorie de formation (training_categories).
 */
export const METIERS = [
  {
    slug: "agent-de-securite",
    label: "agent de sécurité (APS)",
    short: "Agent de sécurité",
    categories: ["aps", "ads_magasin", "ads_ronde", "agent_mobile", "agent_evenementiel"],
    training: "tfp_aps",
    about:
      "L'agent de prévention et de sécurité (APS) surveille des sites, contrôle les accès et effectue des rondes. Le poste exige la carte professionnelle délivrée par le CNAPS, obtenue après la formation TFP APS.",
  },
  {
    slug: "agent-ssiap-1",
    label: "agent SSIAP 1",
    short: "Agent SSIAP 1",
    categories: ["ssiap_1"],
    training: "ssiap_1",
    about:
      "L'agent de sécurité incendie (SSIAP 1) assure la prévention incendie et l'assistance aux personnes dans les établissements recevant du public et les immeubles de grande hauteur. Le poste exige le diplôme SSIAP 1, recyclé tous les trois ans.",
  },
  {
    slug: "chef-equipe-ssiap-2",
    label: "chef d'équipe SSIAP 2",
    short: "Chef d'équipe SSIAP 2",
    categories: ["ssiap_2"],
    training: "ssiap_2",
    about:
      "Le chef d'équipe de sécurité incendie (SSIAP 2) encadre les agents SSIAP 1 et dirige le poste de sécurité. Le poste exige le diplôme SSIAP 2, recyclé tous les trois ans.",
  },
  {
    slug: "chef-de-service-ssiap-3",
    label: "chef de service SSIAP 3",
    short: "Chef de service SSIAP 3",
    categories: ["ssiap_3"],
    training: "ssiap_3",
    about:
      "Le chef de service de sécurité incendie (SSIAP 3) dirige le service de sécurité incendie d'un établissement et conseille l'exploitant. Le poste exige le diplôme SSIAP 3, recyclé tous les trois ans.",
  },
  {
    slug: "agent-cynophile",
    label: "agent cynophile",
    short: "Agent cynophile",
    categories: ["cynophile"],
    training: "dog_handler",
    about:
      "L'agent de sécurité cynophile surveille des sites avec son chien. Il doit détenir la carte professionnelle délivrée par le CNAPS pour l'activité cynophile.",
  },
  {
    slug: "agent-protection-rapprochee",
    label: "agent de protection rapprochée",
    short: "Protection rapprochée",
    categories: ["apr"],
    training: "close_protection",
    about:
      "L'agent de protection rapprochée assure la sécurité physique des personnes. Il doit détenir la carte professionnelle délivrée par le CNAPS pour l'activité de protection physique des personnes.",
  },
  {
    slug: "operateur-videoprotection",
    label: "opérateur vidéoprotection",
    short: "Opérateur vidéoprotection",
    categories: ["operateur_videoprotection_telesurveillance", "operateur_videoprotection", "telesurveillance"],
    training: "video_protection",
    about:
      "L'opérateur en vidéoprotection et télésurveillance surveille des sites à distance depuis un centre de supervision et déclenche les interventions. Il doit détenir la carte professionnelle délivrée par le CNAPS.",
  },
  {
    slug: "agent-surete-aeroportuaire",
    label: "agent de sûreté aéroportuaire",
    short: "Sûreté aéroportuaire",
    categories: ["surete_aeroportuaire"],
    training: "airport_security",
    about:
      "L'agent de sûreté aéroportuaire contrôle les passagers, les bagages et le fret avant l'embarquement. Il doit détenir la carte professionnelle délivrée par le CNAPS et une certification de l'aviation civile.",
  },
  {
    slug: "convoyeur-de-fonds",
    label: "convoyeur de fonds",
    short: "Convoyeur de fonds",
    categories: ["transport_fonds"],
    training: "cash_transport",
    about:
      "Le convoyeur de fonds transporte des fonds et des objets de valeur en véhicule blindé. Il doit détenir la carte professionnelle délivrée par le CNAPS pour l'activité de transport de fonds.",
  },
  {
    slug: "formateur-securite",
    label: "formateur en sécurité",
    short: "Formateur",
    categories: ["formateur"],
    training: null,
    about:
      "Le formateur en sécurité privée prépare les futurs agents aux diplômes et certifications du métier (TFP APS, SSIAP, SST…) dans des centres de formation.",
  },
];

/** « en Île-de-France », « dans le Grand Est », « à La Réunion »… */
const REGION_IN = {
  "Grand Est": "dans le Grand Est",
  "Hauts-de-France": "dans les Hauts-de-France",
  "Pays de la Loire": "dans les Pays de la Loire",
  "La Réunion": "à La Réunion",
  Mayotte: "à Mayotte",
};

export const REGIONS = regions.map((r) => ({
  slug: slugify(r.nom),
  name: r.nom,
  in: REGION_IN[r.nom] ?? `en ${r.nom}`,
}));

const metierBySlug = new Map(METIERS.map((m) => [m.slug, m]));
const regionBySlug = new Map(REGIONS.map((r) => [r.slug, r]));
const metierByCategory = new Map(METIERS.flatMap((m) => m.categories.map((c) => [c, m])));

export const metierFromSlug = (slug) => metierBySlug.get(slug) ?? null;
export const regionFromLandingSlug = (slug) => regionBySlug.get(slug) ?? null;
export const metierOfJob = (job) => metierByCategory.get(job?.category) ?? null;
export const regionOfJob = (job) => REGIONS.find((r) => r.name === job?.region) ?? null;

/** /offres/<métier>, /offres/<région>, /offres/<métier>/<région> */
export function landingPath({ metier, region }) {
  return `/offres/${[metier?.slug, region?.slug].filter(Boolean).join("/")}`;
}

/** Offres d'une page d'atterrissage. */
export function landingJobs(jobs, { metier, region }) {
  return jobs.filter(
    (job) => (!metier || metier.categories.includes(job.category)) && (!region || job.region === region.name),
  );
}

/** Titre (H1 et <title>) : « Offres d'emploi agent SSIAP 1 en Île-de-France ». */
export function landingTitle({ metier, region }) {
  if (metier && region) return `Offres d'emploi ${metier.label} ${region.in}`;
  if (metier) return `Offres d'emploi ${metier.label}`;
  return `Offres d'emploi en sécurité privée ${region.in}`;
}

/** Fil d'Ariane : Accueil › Offres › Métier › Région. */
export function landingCrumbs({ metier, region }) {
  const crumbs = [
    { name: "Accueil", path: "/" },
    { name: "Offres", path: "/jobs" },
  ];
  if (metier) crumbs.push({ name: metier.short, path: landingPath({ metier }) });
  if (region) crumbs.push({ name: region.name, path: landingPath({ metier, region }) });
  return crumbs;
}

/**
 * Filtres de /jobs → page d'atterrissage équivalente (canonical), seulement
 * quand la liste n'est filtrée que par métier et/ou région.
 */
export function landingForJobFilters({ category, region, contract, lastMinute, query }) {
  if (contract || lastMinute || query || !(category || region)) return null;
  const metier = category ? metierByCategory.get(category) : null;
  const place = region ? REGIONS.find((r) => r.name === region) : null;
  if ((category && !metier) || (region && !place)) return null;
  return landingPath({ metier, region: place });
}

/** Montants mensuels et horaires annoncés (bruts tels que saisis par l'entreprise). */
function salaryFigures(job) {
  const n = (v) => (Number(v) > 0 ? Number(v) : null);
  switch (job.salary_type) {
    case "hourly":
      return { hourly: [n(job.salary_hourly)] };
    case "monthly_fixed":
      return { monthly: [n(job.salary_monthly_fixed)] };
    case "monthly_range":
      return { monthly: [n(job.salary_monthly_min), n(job.salary_monthly_max)] };
    case "annual_fixed":
      return { monthly: [n(job.salary_annual_fixed) && n(job.salary_annual_fixed) / 12] };
    case "annual_range":
      return {
        monthly: [
          n(job.salary_annual_min) && n(job.salary_annual_min) / 12,
          n(job.salary_annual_max) && n(job.salary_annual_max) / 12,
        ],
      };
    default:
      return {};
  }
}

const span = (values) => {
  const list = values.filter((v) => v > 0);
  return list.length ? { min: Math.min(...list), max: Math.max(...list) } : null;
};

/**
 * Chiffres d'une liste d'offres : nombre, CDI / CDD, Last Minute, villes
 * (les plus représentées d'abord), fourchettes de salaire annoncées, entreprises.
 */
export function landingStats(jobs) {
  const cities = new Map();
  const companies = new Map();
  const monthly = [];
  const hourly = [];
  for (const job of jobs) {
    const city = job.city?.trim();
    if (city) cities.set(city, (cities.get(city) ?? 0) + 1);
    if (job.company_id && job.companies?.name) {
      const entry = companies.get(job.company_id) ?? { id: job.company_id, ...job.companies, offers: 0 };
      entry.offers += 1;
      companies.set(job.company_id, entry);
    }
    const figures = salaryFigures(job);
    monthly.push(...(figures.monthly ?? []));
    hourly.push(...(figures.hourly ?? []));
  }
  return {
    count: jobs.length,
    cdi: jobs.filter((j) => j.contract_type === "cdi").length,
    cdd: jobs.filter((j) => j.contract_type === "cdd").length,
    lastMinute: jobs.filter((j) => j.isLastMinute).length,
    cities: [...cities].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([name, n]) => ({ name, n })),
    companies: [...companies.values()].sort((a, b) => b.offers - a.offers || a.name.localeCompare(b.name, "fr")),
    monthly: span(monthly),
    hourly: span(hourly),
  };
}

/** Pages d'atterrissage ayant au moins une offre (sitemap, generateStaticParams, liens croisés). */
export function liveLandings(jobs) {
  const pages = new Map();
  const add = (metier, region, job) => {
    const path = landingPath({ metier, region });
    const page = pages.get(path) ?? { path, metier, region, jobs: [] };
    page.jobs.push(job);
    pages.set(path, page);
  };
  for (const job of jobs) {
    const metier = metierOfJob(job);
    const region = regionOfJob(job);
    if (metier) add(metier, null, job);
    if (region) add(null, region, job);
    if (metier && region) add(metier, region, job);
  }
  return [...pages.values()];
}

/** Page demandée : /offres/<segment>[/<region>] → { metier, region }, null si un segment est inconnu (404). */
export function resolveLanding(segment, regionSlug) {
  if (regionSlug !== undefined) {
    const metier = metierFromSlug(segment);
    const region = regionFromLandingSlug(regionSlug);
    return metier && region ? { metier, region } : null;
  }
  const metier = metierFromSlug(segment);
  const region = metier ? null : regionFromLandingSlug(segment);
  return metier || region ? { metier, region } : null;
}

/** Meta description : chiffres réels de la page. */
export function landingDescription({ metier, region }, jobs) {
  const what = metier ? metier.label : "en sécurité privée";
  const where = region ? region.in : "partout en France";
  if (!jobs.length)
    return `Offres d'emploi ${what} ${where} publiées par des entreprises de sécurité validées par WeSafe.`;
  const { count, cdi, cdd, lastMinute, companies } = landingStats(jobs);
  const kinds = [cdi && `${cdi} en CDI`, cdd && `${cdd} en CDD`, lastMinute && `${lastMinute} Last Minute`].filter(
    Boolean,
  );
  const by = companies.length
    ? `, publiée${count > 1 ? "s" : ""} par ${companies.length} entreprise${companies.length > 1 ? "s" : ""} de sécurité validée${companies.length > 1 ? "s" : ""}`
    : "";
  return `${count} offre${count > 1 ? "s" : ""} d'emploi ${what} ${where}${kinds.length ? ` (${kinds.join(", ")})` : ""}${by}. Salaires, villes et recruteurs : postulez avec WeSafe.`;
}

const TITLE_MAX = 60;

/** Métadonnées : sans offre, page affichée mais non indexée (et absente du sitemap). */
export function landingMetadata(landing, jobs) {
  const title = landingTitle(landing);
  return pageMetadata({
    title,
    // « | WeSafe » seulement s'il tient sous 60 caractères
    absolute: `${title} | WeSafe`.length > TITLE_MAX,
    description: landingDescription(landing, jobs),
    path: landingPath(landing),
    noindex: jobs.length === 0,
  });
}
