/*
 * Ce que permet chaque formule entreprise (companies.subscription_status).
 * Valeurs dans la grille unique src/lib/billing/plans.ts ; quota d'offres appliqué
 * en base (plan_limits, trigger job_quota). Miroir côté app : wesafe-app/utils/companyPlan.js.
 *
 * Sans contrat (Standard et Standard+), une candidature sélectionnée se clôt par
 * « Confirmer la mission » (statut `confirmed`).
 */

import { COMPANY_PLAN_KEYS, COMPANY_PLANS, companyPlan, PAID_COMPANY_PLAN_KEYS } from "@/lib/billing/plans";

export const PAID_COMPANY_PLANS = PAID_COMPANY_PLAN_KEYS;

/** Offres publiables sur 30 jours glissants (Last Minute comprises) ; Infinity = illimité. */
export const JOB_LIMITS = Object.fromEntries(
  COMPANY_PLAN_KEYS.map((k) => [k, COMPANY_PLANS[k].maxJobs30d ?? Infinity]),
);
export const jobLimit = (status) => companyPlan(status).maxJobs30d ?? Infinity;

export const hasPaidPlan = (status) => companyPlan(status).monthlyHT > 0;
/** Messagerie avec les candidats. */
export const canMessageCandidates = (status) => companyPlan(status).messaging;
/** Répertoire des candidats scannés (« Mes contacts »). */
export const canUseDirectory = (status) => companyPlan(status).directory;
/** Badge « Entreprise vérifiée » : toute entreprise validée par l'équipe (company_status = active), quelle que soit sa formule. */
export const hasVerifiedBadge = (company) => company?.company_status === "active";
/** Support prioritaire : conversations en tête dans la messagerie du super admin. */
export const hasPrioritySupport = (status) => companyPlan(status).prioritySupport;
/** Génération et signature de contrats. */
export const canGenerateContracts = (status) => companyPlan(status).contracts;

/** Rang d'affichage des offres : sponsorisées d'abord, puis Premium, Standard+, Standard. */
export function jobRank(job, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const plan = companyPlan(job.companies?.subscription_status);
  const tier = plan.topListing ? 0 : plan.priorityListing ? 1 : 2;
  const sponsored = job.sponsorship_date != null && new Date(job.sponsorship_date) >= today;
  return sponsored ? tier : tier + 3;
}

/** Tri des offres : rang (annonces prioritaires), puis les plus récentes. */
export const compareJobs = (a, b) =>
  jobRank(a) - jobRank(b) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
