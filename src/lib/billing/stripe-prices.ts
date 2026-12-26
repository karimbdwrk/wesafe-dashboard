// Serveur uniquement : prix et TVA Stripe de la grille (src/lib/billing/plans.ts).
// Les prix sont retrouvés par leur clé de recherche (lookup_key) et le taux de TVA
// par sa métadonnée `wesafe_key` : rien à recopier dans les variables
// d'environnement, en test comme en live (scripts/stripe-setup.ts les crée).
import type Stripe from "stripe";

import {
  BILLING_CYCLES,
  type BillingCycle,
  CENTER_PLANS,
  COMPANY_PLANS,
  LAST_MINUTE,
  PAID_CENTER_PLAN_KEYS,
  PAID_COMPANY_PLAN_KEYS,
  type PaidCenterPlanKey,
  type PaidCompanyPlanKey,
  STRIPE_VAT_KEY,
} from "@/lib/billing/plans";
import { stripe } from "@/lib/stripe/stripe";

export class BillingConfigError extends Error {}

const SETUP_HINT = "lancez scripts/stripe-setup.ts sur ce compte Stripe";

// Clé de recherche → formule (et inversement)
type PlanMatch<P> = { plan: P; cycle: BillingCycle };
const COMPANY_KEYS = new Map<string, PlanMatch<PaidCompanyPlanKey>>(
  PAID_COMPANY_PLAN_KEYS.flatMap((plan) =>
    BILLING_CYCLES.map((cycle) => [COMPANY_PLANS[plan].stripeLookupKey?.[cycle] as string, { plan, cycle }] as const),
  ),
);
const CENTER_KEYS = new Map<string, PlanMatch<PaidCenterPlanKey>>(
  PAID_CENTER_PLAN_KEYS.flatMap((plan) =>
    BILLING_CYCLES.map((cycle) => [CENTER_PLANS[plan].stripeLookupKey?.[cycle] as string, { plan, cycle }] as const),
  ),
);

// Anciens prix (avant la grille HT) encore configurés dans l'environnement : reconnus
// pour les abonnements existants, jamais proposés.
const LEGACY_ENV: Record<string, string> = {
  STRIPE_PRICE_STANDARD_PLUS_MONTHLY: "wesafe_standard_plus_monthly",
  STRIPE_PRICE_STANDARD_PLUS_YEARLY: "wesafe_standard_plus_yearly",
  STRIPE_PRICE_PREMIUM_MONTHLY: "wesafe_premium_monthly",
  STRIPE_PRICE_PREMIUM_YEARLY: "wesafe_premium_yearly",
  STRIPE_PRICE_CENTER_PLUS_MONTHLY: "wesafe_center_plus_monthly",
  STRIPE_PRICE_CENTER_PLUS_YEARLY: "wesafe_center_plus_yearly",
  STRIPE_PRICE_CENTER_PREMIUM_MONTHLY: "wesafe_center_premium_monthly",
  STRIPE_PRICE_CENTER_PREMIUM_YEARLY: "wesafe_center_premium_yearly",
};
const legacyKeyOf = (priceId: string) =>
  Object.entries(LEGACY_ENV).find(([env]) => process.env[env]?.trim() === priceId)?.[1] ?? null;

// Caches (une instance serveur) : clé → prix, prix → clé
const priceByKey = new Map<string, string>();
const keyByPrice = new Map<string, string | null>();
let vatRateId: string | null = null;

/** Identifiant du prix actif portant cette clé de recherche. */
export async function priceIdFor(lookupKey: string): Promise<string> {
  const cached = priceByKey.get(lookupKey);
  if (cached) return cached;
  const { data } = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  const id = data[0]?.id;
  if (!id) throw new BillingConfigError(`Prix Stripe « ${lookupKey} » introuvable : ${SETUP_HINT}.`);
  priceByKey.set(lookupKey, id);
  keyByPrice.set(id, lookupKey);
  return id;
}

export const companyPriceId = (plan: PaidCompanyPlanKey, cycle: BillingCycle) =>
  priceIdFor(COMPANY_PLANS[plan].stripeLookupKey?.[cycle] as string);

export const centerPriceId = (plan: PaidCenterPlanKey, cycle: BillingCycle) =>
  priceIdFor(CENTER_PLANS[plan].stripeLookupKey?.[cycle] as string);

export const lastMinutePriceId = (kind: "unit" | "pack") => priceIdFor(LAST_MINUTE.stripeLookupKey[kind]);

/** Prix d'abonnement des centres (portail Stripe dédié). */
export const allCenterPriceIds = () =>
  Promise.all(PAID_CENTER_PLAN_KEYS.flatMap((plan) => BILLING_CYCLES.map((cycle) => centerPriceId(plan, cycle))));

/** Prix d'abonnement des entreprises (portail Stripe dédié). */
export const allCompanyPriceIds = () =>
  Promise.all(PAID_COMPANY_PLAN_KEYS.flatMap((plan) => BILLING_CYCLES.map((cycle) => companyPriceId(plan, cycle))));

/** Taux de TVA 20 % (prix HT, `tax_behavior: exclusive`). */
export async function vatTaxRateId(): Promise<string> {
  if (vatRateId) return vatRateId;
  for await (const rate of stripe.taxRates.list({ active: true, limit: 100 })) {
    if (rate.metadata?.wesafe_key === STRIPE_VAT_KEY) {
      vatRateId = rate.id;
      return rate.id;
    }
  }
  throw new BillingConfigError(`Taux de TVA Stripe introuvable : ${SETUP_HINT}.`);
}

type PriceRef = Stripe.Price | string | null | undefined;

/** Clé de recherche d'un prix (objet Stripe, ou identifiant d'un prix déjà vu / ancien prix). */
function lookupKeyOf(price: PriceRef): string | null {
  if (!price) return null;
  if (typeof price !== "string") {
    if (price.lookup_key) {
      keyByPrice.set(price.id, price.lookup_key);
      return price.lookup_key;
    }
    return legacyKeyOf(price.id);
  }
  return keyByPrice.get(price) ?? legacyKeyOf(price);
}

/** Formule et cycle d'un prix d'abonnement entreprise. */
export const companyPlanFromPrice = (price: PriceRef) => COMPANY_KEYS.get(lookupKeyOf(price) ?? "") ?? null;

/** Offre et cycle d'un prix d'abonnement centre. */
export const centerPlanFromPrice = (price: PriceRef) => CENTER_KEYS.get(lookupKeyOf(price) ?? "") ?? null;

/** Prix lu chez Stripe si seul son identifiant est connu (lignes de facture). */
export async function resolvePrice(price: PriceRef): Promise<PriceRef> {
  if (!price || typeof price !== "string" || keyByPrice.has(price) || legacyKeyOf(price)) return price;
  try {
    return await stripe.prices.retrieve(price);
  } catch {
    return price;
  }
}
