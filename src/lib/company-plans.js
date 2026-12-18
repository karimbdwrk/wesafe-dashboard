/*
 * Ce que permet chaque formule entreprise (companies.subscription_status).
 * Source unique des règles côté site ; miroir de wesafe-app/utils/companyPlan.js.
 * Les textes des offres (lib/pricing-data.ts, CGV, CGU) décrivent exactement ces règles.
 *
 *   Standard   : 3 offres / 30 jours, suivi des candidatures, support par email
 *   Standard+  : 10 offres, annonces prioritaires, messagerie candidats, support prioritaire,
 *                badge entreprise vérifiée, répertoire des candidats scannés
 *   Premium    : offres illimitées, génération de contrats
 *
 * Sans contrat (Standard et Standard+), une candidature sélectionnée se clôt par
 * « Confirmer la mission » (statut `confirmed`).
 */

export const PAID_COMPANY_PLANS = ["standard_plus", "premium"];

const planOf = (status) => status ?? "standard";

/** Offres publiables sur 30 jours glissants (Last Minute comprises). */
export const JOB_LIMITS = { standard: 3, standard_plus: 10, premium: Infinity };
export const jobLimit = (status) => JOB_LIMITS[planOf(status)] ?? 3;

export const hasPaidPlan = (status) => PAID_COMPANY_PLANS.includes(planOf(status));
/** Messagerie avec les candidats. */
export const canMessageCandidates = hasPaidPlan;
/** Répertoire des candidats scannés (« Mes contacts »). */
export const canUseDirectory = hasPaidPlan;
/** Badge « Entreprise vérifiée » (avec un compte validé). */
export const hasVerifiedBadge = hasPaidPlan;
/** Support prioritaire : conversations en tête dans la messagerie du super admin. */
export const hasPrioritySupport = hasPaidPlan;
/** Génération et signature de contrats. */
export const canGenerateContracts = (status) => planOf(status) === "premium";

/** Rang d'affichage des offres : sponsorisées d'abord, puis Premium, Standard+, Standard. */
export function jobRank(job, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tier = { premium: 0, standard_plus: 1 }[job.companies?.subscription_status] ?? 2;
  const sponsored = job.sponsorship_date != null && new Date(job.sponsorship_date) >= today;
  return sponsored ? tier : tier + 3;
}

/** Tri des offres : rang (annonces prioritaires), puis les plus récentes. */
export const compareJobs = (a, b) =>
  jobRank(a) - jobRank(b) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
