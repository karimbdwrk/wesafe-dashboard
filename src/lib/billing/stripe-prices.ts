// Serveur uniquement : identifiants des prix Stripe, lus dans les variables
// d'environnement nommées par la grille (src/lib/billing/plans.ts).
import {
  BILLING_CYCLES,
  type BillingCycle,
  CENTER_PLANS,
  COMPANY_PLANS,
  PAID_CENTER_PLAN_KEYS,
  PAID_COMPANY_PLAN_KEYS,
  type PaidCenterPlanKey,
  type PaidCompanyPlanKey,
} from "@/lib/billing/plans";

const env = (name: string | undefined) => (name ? (process.env[name]?.trim() ?? "") : "");

/** Prix Stripe d'une formule entreprise payante ("" si non configuré). */
export const companyPriceId = (plan: PaidCompanyPlanKey, cycle: BillingCycle) =>
  env(COMPANY_PLANS[plan].stripePriceEnv?.[cycle]);

/** Prix Stripe d'une offre centre payante ("" si non configuré). */
export const centerPriceId = (plan: PaidCenterPlanKey, cycle: BillingCycle) =>
  env(CENTER_PLANS[plan].stripePriceEnv?.[cycle]);

/** Formule et cycle d'un prix Stripe d'abonnement entreprise. */
export function companyPlanFromPrice(priceId: string | null | undefined) {
  if (!priceId) return null;
  for (const plan of PAID_COMPANY_PLAN_KEYS) {
    for (const cycle of BILLING_CYCLES) if (companyPriceId(plan, cycle) === priceId) return { plan, cycle };
  }
  return null;
}

/** Offre et cycle d'un prix Stripe d'abonnement centre. */
export function centerPlanFromPrice(priceId: string | null | undefined) {
  if (!priceId) return null;
  for (const plan of PAID_CENTER_PLAN_KEYS) {
    for (const cycle of BILLING_CYCLES) if (centerPriceId(plan, cycle) === priceId) return { plan, cycle };
  }
  return null;
}

/** Tous les prix d'abonnement centre configurés (portail Stripe dédié). */
export const allCenterPriceIds = () =>
  PAID_CENTER_PLAN_KEYS.flatMap((plan) => BILLING_CYCLES.map((cycle) => centerPriceId(plan, cycle))).filter(Boolean);
