/*
 * Encarts publicitaires de l'accueil candidat de l'app (super admin).
 * Table home_ads et fonctions en base : migration 20270111090000_home_ads.sql de
 * wesafe-app. Le carrousel de l'app ouvre `link_url` (web) ou pousse `app_route`
 * (expo-router) : les routes ci-dessous doivent exister dans l'app.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Extrait un identifiant d'un lien collé (ex. https://wesafeapp.fr/jobs/<id>) ou d'un id brut. */
export const extractUuid = (value) =>
  String(value ?? "")
    .match(UUID)?.[0]
    ?.toLowerCase() ?? null;

/** Pages de l'app qu'une publicité peut ouvrir. */
export const APP_TARGETS = [
  { key: "job", label: "Fiche d'une offre", param: "job", build: (id) => `/job?id=${id}` },
  { key: "training", label: "Fiche d'une formation", param: "training", build: (id) => `/training?id=${id}` },
  {
    key: "training_category",
    label: "Formations d'une spécialité",
    param: "category",
    build: (code) => `/trainings?category=${encodeURIComponent(code)}`,
  },
  { key: "jobs", label: "Toutes les offres", build: () => "/tabs/(tabs)/tab2" },
  { key: "last_minute", label: "Offres Last Minute", build: () => "/tabs/(tabs)/tab3" },
  { key: "trainings", label: "Catalogue des formations", build: () => "/tabs/(tabs)/tab4" },
];

export const appTarget = (key) => APP_TARGETS.find((t) => t.key === key);

/** Retrouve la page et son paramètre à partir d'une route enregistrée. */
export function parseAppRoute(route) {
  if (!route) return { target: "jobs", value: "" };
  let m = route.match(/^\/job\?id=(.+)$/);
  if (m) return { target: "job", value: m[1] };
  m = route.match(/^\/training\?id=(.+)$/);
  if (m) return { target: "training", value: m[1] };
  m = route.match(/^\/trainings\?category=(.+)$/);
  if (m) return { target: "training_category", value: decodeURIComponent(m[1]) };
  const simple = APP_TARGETS.find((t) => !t.param && t.build() === route);
  return { target: simple?.key ?? "jobs", value: "" };
}

/**
 * Page publique d'un centre sur le site (l'app n'a pas de fiche centre côté
 * candidat) : enregistrée comme lien web, retrouvée à l'édition.
 */
export const SITE_URL = "https://wesafeapp.fr";
export const centerPageUrl = (id) => `${SITE_URL}/centres/${id}`;
export function parseCenterUrl(url) {
  const m = String(url ?? "").match(/^https:\/\/wesafeapp\.fr\/centres\/([0-9a-f-]{36})\/?$/i);
  return m ? m[1].toLowerCase() : null;
}

export const ADVERTISER_TYPES = [
  { key: "company", label: "Entreprise" },
  { key: "center", label: "Centre de formation" },
  { key: "other", label: "Autre" },
];

export const advertiserTypeLabel = (key) => ADVERTISER_TYPES.find((t) => t.key === key)?.label ?? "";

/** Date du jour à Paris (AAAA-MM-JJ), comme la base. */
export const parisToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

/** Statut affiché d'une publicité. */
export function adStatus(ad, today = parisToday()) {
  if (!ad.is_active) return "paused";
  if (ad.starts_on > today) return "scheduled";
  if (ad.ends_on < today) return "ended";
  return "running";
}

export const AD_STATUS = {
  running: { label: "En ligne", className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400" },
  scheduled: { label: "Programmée", className: "bg-sky-500/12 text-sky-700 dark:text-sky-400" },
  ended: { label: "Terminée", className: "bg-muted text-muted-foreground" },
  paused: { label: "Suspendue", className: "bg-amber-500/12 text-amber-700 dark:text-amber-400" },
};
