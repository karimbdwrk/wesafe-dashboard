/**
 * Droits des administrateurs du dashboard, par rubrique.
 *   super_admin : tous les droits (y compris Démo et Administrateurs) ;
 *   admin       : droits cochés dans admins.permissions, { rubrique: [actions] }.
 * Appliqués en base par la migration 20270113090000_admin_permissions de l'app
 * (garder la liste des rubriques et des actions alignée), par les routes API
 * (forbidUnlessAdminCan) et, pour l'affichage, par le menu, AdminGuard et les pages.
 */

export const ACTIONS = [
  { key: "read", label: "Voir" },
  { key: "validate", label: "Valider" },
  { key: "update", label: "Modifier" },
  { key: "delete", label: "Supprimer" },
];

export const ACTION_LABELS = Object.fromEntries(ACTIONS.map((a) => [a.key, a.label]));

/**
 * Rubriques. `actions` : actions possibles (les autres n'ont pas de sens) ;
 * `hints` : ce que couvre chaque action ; `paths` : pages du dashboard.
 */
export const MODULES = [
  {
    key: "candidates",
    label: "Candidats",
    group: "Plateforme",
    actions: ["read", "validate", "update", "delete"],
    hints: {
      read: "Liste, fiches, documents",
      validate: "Statut du profil, identité, n° de sécurité sociale, cartes et diplômes",
      update: "Modifier la fiche",
      delete: "Bloquer ou supprimer le compte",
    },
    paths: ["/dashboard/candidats", "/dashboard/users"],
  },
  {
    key: "companies",
    label: "Entreprises",
    group: "Plateforme",
    actions: ["read", "validate", "update", "delete"],
    hints: {
      read: "Liste, fiches, K-BIS",
      validate: "Statut du compte, K-BIS, signature et tampon",
      update: "Modifier la fiche et la formule",
      delete: "Bloquer ou supprimer le compte",
    },
    paths: ["/dashboard/entreprises", "/dashboard/users"],
  },
  {
    key: "jobs",
    label: "Offres d'emploi",
    group: "Plateforme",
    actions: ["read", "validate", "update"],
    hints: { read: "Liste des offres", validate: "Changer le statut", update: "Modifier le titre" },
    paths: ["/dashboard/jobs"],
  },
  {
    key: "support",
    label: "Messagerie support",
    group: "Plateforme",
    actions: ["read", "update"],
    hints: { read: "Lire les conversations", update: "Répondre" },
    paths: ["/dashboard/messages"],
  },
  {
    key: "blog",
    label: "Blog",
    group: "Plateforme",
    actions: ["read", "validate", "update", "delete"],
    hints: { read: "Articles", validate: "Publier, dépublier", update: "Écrire, modifier", delete: "Supprimer" },
    paths: ["/dashboard/blog"],
  },
  {
    key: "newsletter",
    label: "Newsletter",
    group: "Plateforme",
    actions: ["read", "delete"],
    hints: { read: "Inscrits, export", delete: "Désinscrire" },
    paths: ["/dashboard/newsletter"],
  },
  {
    key: "ads",
    label: "Publicités",
    group: "Plateforme",
    actions: ["read", "validate", "update", "delete"],
    hints: {
      read: "Encarts et statistiques",
      validate: "Activer, mettre en pause",
      update: "Créer, modifier",
      delete: "Supprimer",
    },
    paths: ["/dashboard/publicites"],
  },
  {
    key: "finance",
    label: "Finance",
    group: "Suivi",
    actions: ["read"],
    hints: { read: "Revenus et paiements" },
    paths: ["/dashboard/finance"],
  },
  {
    key: "contracts",
    label: "Contrats",
    group: "Suivi",
    actions: ["read"],
    hints: { read: "Liste et aperçu des contrats" },
    paths: ["/dashboard/contracts"],
  },
  {
    // Pas de page dédiée : bouton « Offrir » dans les fiches entreprise et centre.
    // Vérifié par /api/admin/gifts (service role), pas par la migration des droits.
    key: "gifts",
    label: "Gestes commerciaux",
    group: "Suivi",
    actions: ["update"],
    hints: { update: "Offrir des mois d'abonnement, des crédits, du sponsoring ou un Last Minute" },
    paths: [],
  },
  {
    key: "centers",
    label: "Centres de formation",
    group: "Formation",
    actions: ["read", "validate", "delete"],
    hints: {
      read: "Liste, fiches, documents légaux",
      validate: "Documents légaux, statut du centre",
      delete: "Bloquer ou supprimer le compte",
    },
    paths: ["/dashboard/formation/centres", "/dashboard/formation/validation"],
  },
  {
    key: "trainers",
    label: "Formateurs",
    group: "Formation",
    actions: ["read", "validate", "delete"],
    hints: {
      read: "Liste, justificatifs",
      validate: "Justificatifs et spécialités",
      delete: "Retirer le statut de formateur",
    },
    paths: ["/dashboard/formation/formateurs", "/dashboard/formation/validation"],
  },
  {
    key: "training_stats",
    label: "Statistiques formation",
    group: "Formation",
    actions: ["read"],
    hints: { read: "Centres, catalogue, réservations" },
    paths: ["/dashboard/formation/statistiques"],
  },
];

export const MODULE_KEYS = MODULES.map((m) => m.key);
const BY_KEY = Object.fromEntries(MODULES.map((m) => [m.key, m]));

/** Pages réservées aux super admins, quels que soient les droits. */
export const SUPER_ADMIN_PATHS = ["/dashboard/demo", "/dashboard/administrateurs", "/dashboard/version-app"];

/**
 * Nettoie un objet de droits : rubriques et actions connues seulement, et
 * toute action autre que « Voir » implique « Voir » (pour les rubriques qui en ont un).
 */
export function normalizePermissions(input) {
  const out = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const m of MODULES) {
    const raw = Array.isArray(input[m.key]) ? input[m.key] : [];
    const actions = m.actions.filter((a) => raw.includes(a));
    if (actions.length && m.actions.includes("read") && !actions.includes("read")) actions.unshift("read");
    if (actions.length) out[m.key] = actions;
  }
  return out;
}

/** Accès de l'admin connecté : { role, permissions } (null = pas admin). */
export function can(access, module, action = "read") {
  if (!access) return false;
  if (access.role === "super_admin") return true;
  if (access.role !== "admin") return false;
  return !!access.permissions?.[module]?.includes(action);
}

/** Au moins un droit de lecture parmi ces rubriques. */
export function canAny(access, modules, action = "read") {
  return modules.some((m) => can(access, m, action));
}

/** Rubriques qui donnent accès à une page du dashboard (null = page non soumise aux droits). */
export function modulesForPath(pathname) {
  if (!pathname) return null;
  const hits = MODULES.filter((m) => m.paths.some((p) => pathname === p || pathname.startsWith(`${p}/`)));
  return hits.length ? hits.map((m) => m.key) : null;
}

/** Une page du dashboard est-elle accessible ? */
export function canOpenPath(access, pathname) {
  if (!access) return false;
  if (access.role === "super_admin") return true;
  if (SUPER_ADMIN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  const modules = modulesForPath(pathname);
  return modules ? canAny(access, modules) : true;
}

/** Résumé court des droits (liste des administrateurs). */
export function permissionsSummary(permissions) {
  const p = normalizePermissions(permissions);
  const keys = Object.keys(p);
  if (keys.length === 0) return "Aucun droit";
  return keys.map((k) => BY_KEY[k].label).join(", ");
}

export const moduleLabel = (key) => BY_KEY[key]?.label ?? key;

/** Modèles proposés à la création. */
export const PRESETS = [
  {
    key: "readonly",
    label: "Lecture seule",
    build: () => Object.fromEntries(MODULES.map((m) => [m.key, ["read"]])),
  },
  {
    key: "moderator",
    label: "Modérateur",
    build: () =>
      Object.fromEntries(
        MODULES.filter((m) => ["candidates", "companies", "jobs", "centers", "trainers"].includes(m.key)).map((m) => [
          m.key,
          m.actions.filter((a) => a === "read" || a === "validate"),
        ]),
      ),
  },
  {
    key: "training",
    label: "Formation",
    build: () => Object.fromEntries(MODULES.filter((m) => m.group === "Formation").map((m) => [m.key, [...m.actions]])),
  },
  {
    key: "all",
    label: "Tout",
    build: () => Object.fromEntries(MODULES.map((m) => [m.key, [...m.actions]])),
  },
];
