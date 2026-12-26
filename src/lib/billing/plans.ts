/*
 * Grille tarifaire WeSafe : SOURCE UNIQUE des formules, prix, quotas et options.
 *
 * - Prix saisis HORS TAXES ; le TTC se calcule (`ttc`), jamais écrit à la main.
 * - Quotas : appliqués en base par la table `plan_limits` (migration
 *   20270204090000_plan_limits de l'app), dont les valeurs doivent être
 *   identiques à celles-ci (test `plans.test.ts`, contrôle en ligne `npm run check:plans`).
 * - App mobile : lit cette grille via GET /api/billing/plans (copie de secours
 *   générée par `npm run sync:plans` dans wesafe-app/constants/billingPlans.json).
 * - Stripe : chaque prix porte une clé de recherche (lookup_key) nommée ici ; les prix
 *   sont créés par scripts/stripe-setup.ts (test puis live) et retrouvés par le
 *   serveur avec src/lib/billing/stripe-prices.ts. Prix HT, TVA ajoutée par Stripe.
 *
 * `null` = illimité. Aucun autre fichier ne doit contenir de prix ou de quota.
 */

export const VAT_RATE = 0.2;

/** Montant TTC d'un prix HT, arrondi au centime. */
export const ttc = (ht: number) => Math.round(ht * (1 + VAT_RATE) * 100) / 100;

/** Taux de TVA Stripe (créé par scripts/stripe-setup.ts, retrouvé par cette métadonnée `wesafe_key`). */
export const STRIPE_VAT_KEY = "wesafe_vat_fr_20";

/** Montant en centimes (Stripe). */
export const cents = (amount: number) => Math.round(amount * 100);

export type BillingCycle = "monthly" | "yearly";
export const BILLING_CYCLES: readonly BillingCycle[] = ["monthly", "yearly"];

// -----------------------------------------------------------------------------
// Entreprises de sécurité (companies.subscription_status)
// -----------------------------------------------------------------------------

export type CompanyPlanKey = "standard" | "standard_plus" | "premium";
export type PaidCompanyPlanKey = Exclude<CompanyPlanKey, "standard">;

export interface CompanyPlan {
  key: CompanyPlanKey;
  label: string;
  /** Prix HT ; 0 = gratuit. L'annuel vaut 10 mensualités (2 mois offerts). */
  monthlyHT: number;
  yearlyHT: number;
  /** Offres publiées sur 30 jours glissants (Last Minute comprises). */
  maxJobs30d: number | null;
  /** Crédits Last Minute remis à ce nombre au début de chaque mois d'abonnement (non cumulables). */
  monthlyLastMinuteCredits: number;
  popular: boolean;
  /** Annonces prioritaires (rang 1 du tri des offres) ; Premium : en tête (rang 0). */
  priorityListing: boolean;
  topListing: boolean;
  /** Messagerie avec les candidats. */
  messaging: boolean;
  /** Répertoire des candidats scannés (« Mes contacts »). */
  directory: boolean;
  /** Support prioritaire (conversations en tête dans la messagerie support). */
  prioritySupport: boolean;
  /** Génération et signature de contrats. */
  contracts: boolean;
  /** Clés de recherche des prix Stripe (formules payantes). */
  stripeLookupKey: Record<BillingCycle, string> | null;
}

export const COMPANY_PLANS: Record<CompanyPlanKey, CompanyPlan> = {
  standard: {
    key: "standard",
    label: "Standard",
    monthlyHT: 0,
    yearlyHT: 0,
    maxJobs30d: 3,
    monthlyLastMinuteCredits: 0,
    popular: false,
    priorityListing: false,
    topListing: false,
    messaging: false,
    directory: false,
    prioritySupport: false,
    contracts: false,
    stripeLookupKey: null,
  },
  standard_plus: {
    key: "standard_plus",
    label: "Standard+",
    monthlyHT: 39,
    yearlyHT: 390,
    maxJobs30d: 10,
    monthlyLastMinuteCredits: 0,
    popular: false,
    priorityListing: true,
    topListing: false,
    messaging: true,
    directory: true,
    prioritySupport: true,
    contracts: false,
    stripeLookupKey: { monthly: "wesafe_standard_plus_monthly", yearly: "wesafe_standard_plus_yearly" },
  },
  premium: {
    key: "premium",
    label: "Premium",
    monthlyHT: 79,
    yearlyHT: 790,
    maxJobs30d: null,
    monthlyLastMinuteCredits: 5,
    popular: true,
    priorityListing: true,
    topListing: true,
    messaging: true,
    directory: true,
    prioritySupport: true,
    contracts: true,
    stripeLookupKey: { monthly: "wesafe_premium_monthly", yearly: "wesafe_premium_yearly" },
  },
};

/** Ordre d'affichage, de la moins chère à la plus chère. */
export const COMPANY_PLAN_KEYS: readonly CompanyPlanKey[] = ["standard", "standard_plus", "premium"];
export const PAID_COMPANY_PLAN_KEYS: readonly PaidCompanyPlanKey[] = ["standard_plus", "premium"];

/** Formule d'une entreprise (Standard si inconnue ou absente). */
export const companyPlan = (key: string | null | undefined): CompanyPlan =>
  COMPANY_PLANS[(key ?? "standard") as CompanyPlanKey] ?? COMPANY_PLANS.standard;

export const isPaidCompanyPlanKey = (key: unknown): key is PaidCompanyPlanKey =>
  key === "standard_plus" || key === "premium";

// -----------------------------------------------------------------------------
// Centres de formation (training_centers.subscription_status)
// -----------------------------------------------------------------------------

export type CenterPlanKey = "center_standard" | "center_plus" | "center_premium";
export type PaidCenterPlanKey = Exclude<CenterPlanKey, "center_standard">;

export interface CenterPlan {
  key: CenterPlanKey;
  label: string;
  monthlyHT: number;
  yearlyHT: number;
  /** Sessions programmées et pas encore terminées de formations publiées. */
  maxActiveSessions: number | null;
  /** Formateurs rattachés. */
  maxTrainers: number | null;
  /** Offres de formateur publiées sur 30 jours glissants. */
  maxTrainerOffers30d: number | null;
  popular: boolean;
  /** Statistiques d'activité de l'accueil centre. */
  stats: boolean;
  /** Messagerie avec les inscrits et support par messagerie. */
  messaging: boolean;
  /** Liste d'émargement PDF d'une session. */
  attendanceSheet: boolean;
  /** Rappels J-7 et J-1 aux inscrits. */
  reminders: boolean;
  /** Mise en avant dans le catalogue et recyclages ciblés. */
  catalogBoost: boolean;
  stripeLookupKey: Record<BillingCycle, string> | null;
}

export const CENTER_PLANS: Record<CenterPlanKey, CenterPlan> = {
  center_standard: {
    key: "center_standard",
    label: "Standard",
    monthlyHT: 0,
    yearlyHT: 0,
    maxActiveSessions: 3,
    maxTrainers: 3,
    maxTrainerOffers30d: 3,
    popular: false,
    stats: false,
    messaging: false,
    attendanceSheet: false,
    reminders: false,
    catalogBoost: false,
    stripeLookupKey: null,
  },
  center_plus: {
    key: "center_plus",
    label: "Plus",
    monthlyHT: 29,
    yearlyHT: 290,
    maxActiveSessions: 15,
    maxTrainers: 15,
    maxTrainerOffers30d: 10,
    popular: true,
    stats: true,
    messaging: true,
    attendanceSheet: true,
    reminders: true,
    catalogBoost: false,
    stripeLookupKey: { monthly: "wesafe_center_plus_monthly", yearly: "wesafe_center_plus_yearly" },
  },
  center_premium: {
    key: "center_premium",
    label: "Premium",
    monthlyHT: 59,
    yearlyHT: 590,
    maxActiveSessions: null,
    maxTrainers: null,
    maxTrainerOffers30d: null,
    popular: false,
    stats: true,
    messaging: true,
    attendanceSheet: true,
    reminders: true,
    catalogBoost: true,
    stripeLookupKey: { monthly: "wesafe_center_premium_monthly", yearly: "wesafe_center_premium_yearly" },
  },
};

export const CENTER_PLAN_KEYS: readonly CenterPlanKey[] = ["center_standard", "center_plus", "center_premium"];
export const PAID_CENTER_PLAN_KEYS: readonly PaidCenterPlanKey[] = ["center_plus", "center_premium"];

export const centerPlan = (key: string | null | undefined): CenterPlan =>
  CENTER_PLANS[(key ?? "center_standard") as CenterPlanKey] ?? CENTER_PLANS.center_standard;

export const isPaidCenterPlanKey = (key: unknown): key is PaidCenterPlanKey =>
  key === "center_plus" || key === "center_premium";

// -----------------------------------------------------------------------------
// Options des entreprises
// -----------------------------------------------------------------------------

export const LAST_MINUTE = {
  /** Crédit à l'unité, HT. */
  unitHT: 6,
  /** Pack de crédits, HT. */
  pack: { credits: 10, priceHT: 50 },
  /** Validité des crédits achetés, en mois après l'achat. */
  purchaseValidityMonths: 12,
  /** Achat à l'unité : quantité maximale par paiement. */
  maxUnitsPerPurchase: 20,
  stripeLookupKey: { unit: "wesafe_lastminute_unit", pack: "wesafe_lastminute_pack" },
} as const;

export type SponsorshipKey = "1w" | "2w" | "1m";

/** Sponsoring d'une annonce : prix HT (TTC : 11,99 / 21,59 / 35,99 €). */
export const SPONSORSHIP: Record<SponsorshipKey, { label: string; days: number; priceHT: number }> = {
  "1w": { label: "1 semaine", days: 7, priceHT: 9.99 },
  "2w": { label: "2 semaines", days: 14, priceHT: 17.99 },
  "1m": { label: "1 mois", days: 30, priceHT: 29.99 },
};

export const SPONSORSHIP_KEYS: readonly SponsorshipKey[] = ["1w", "2w", "1m"];

/** Remise de l'annuel par rapport à 12 mensualités, en mois offerts (2 pour la grille actuelle). */
export const yearlyFreeMonths = (plan: { monthlyHT: number; yearlyHT: number }) =>
  plan.monthlyHT ? Math.round(12 - plan.yearlyHT / plan.monthlyHT) : 0;

/** Grille complète, sérialisable (GET /api/billing/plans, copie de l'app). */
export const BILLING_GRID = {
  version: 1,
  vatRate: VAT_RATE,
  companyPlans: COMPANY_PLAN_KEYS.map((k) => COMPANY_PLANS[k]),
  centerPlans: CENTER_PLAN_KEYS.map((k) => CENTER_PLANS[k]),
  lastMinute: LAST_MINUTE,
  sponsorship: SPONSORSHIP_KEYS.map((k) => ({ key: k, ...SPONSORSHIP[k] })),
};
