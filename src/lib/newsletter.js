/**
 * Profils proposés dans le formulaire newsletter (« Je suis… ») et reconnus
 * par la page admin /dashboard/newsletter. Valeur stockée dans
 * newsletter_subscribers.role. L'ordre est celui du menu déroulant.
 */
export const NEWSLETTER_ROLES = [
  {
    key: "candidat",
    option: "Agent de sécurité",
    label: "Candidat",
    plural: "Candidats",
    group: "candidates",
    className: "bg-primary/10 text-primary",
    color: "var(--primary)",
  },
  {
    key: "debutant",
    option: "Débutant ou en reconversion",
    label: "Débutant",
    plural: "Débutants",
    group: "candidates",
    className: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    color: "oklch(0.7 0.14 230)",
  },
  {
    key: "company",
    option: "Entreprise de sécurité",
    label: "Entreprise",
    plural: "Entreprises",
    group: "pros",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    color: "oklch(0.78 0.15 75)",
  },
  {
    key: "center",
    option: "Centre de formation",
    label: "Centre de formation",
    plural: "Centres",
    group: "pros",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    color: "oklch(0.7 0.14 165)",
  },
  {
    key: "trainer",
    option: "Formateur",
    label: "Formateur",
    plural: "Formateurs",
    group: "pros",
    className: "bg-pink-500/10 text-pink-700 dark:text-pink-300",
    color: "oklch(0.66 0.2 340)",
  },
  {
    key: "other",
    option: "Autre",
    label: "Autre",
    plural: "Autres",
    group: "other",
    className: "bg-muted text-muted-foreground",
    color: "oklch(0.7 0.02 260)",
  },
];

export const NEWSLETTER_ROLE_BY_KEY = Object.fromEntries(NEWSLETTER_ROLES.map((r) => [r.key, r]));
