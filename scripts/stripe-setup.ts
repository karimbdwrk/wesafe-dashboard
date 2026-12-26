// Met le compte Stripe en conformité avec la grille tarifaire (src/lib/billing/plans.ts).
// Idempotent : peut être relancé sans risque, ne modifie que ce qui diffère.
//
//   1. Taux de TVA « TVA 20 % » (France, non inclus dans le prix), métadonnée wesafe_key.
//   2. Produits WeSafe (métadonnée wesafe_key) et prix HT (tax_behavior: exclusive) portant
//      leur clé de recherche (lookup_key) : un prix dont le montant change est recréé, la clé
//      lui est transférée et l'ancien est archivé.
//   3. Anciens prix archivés : ceux des variables STRIPE_PRICE_* et les autres prix actifs
//      des produits WeSafe. Aucun abonnement n'est modifié.
//   4. Webhook <site>/api/stripe/webhook : événements nécessaires cochés.
//
// Usage :
//   node scripts/stripe-setup.ts                 # clé STRIPE_SECRET_KEY du .env (mode test)
//   node scripts/stripe-setup.ts --dry-run       # affiche ce qui serait fait
//   STRIPE_SECRET_KEY=sk_live_… node scripts/stripe-setup.ts --live   # live (refusé sans --live)
//   --webhook-url https://wesafeapp.fr/api/stripe/webhook   (valeur par défaut)

import Stripe from "stripe";

import {
  CENTER_PLANS,
  COMPANY_PLANS,
  cents,
  LAST_MINUTE,
  PAID_CENTER_PLAN_KEYS,
  PAID_COMPANY_PLAN_KEYS,
  STRIPE_VAT_KEY,
  VAT_RATE,
} from "../src/lib/billing/plans.ts";
import { existsSync } from "node:fs";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const LIVE = args.includes("--live");
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const WEBHOOK_URL = flag("--webhook-url", "https://wesafeapp.fr/api/stripe/webhook");

if (!process.env.STRIPE_SECRET_KEY && existsSync(".env")) process.loadEnvFile(".env");
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
if (!KEY) throw new Error("STRIPE_SECRET_KEY manquante.");
const isLive = KEY.startsWith("sk_live_") || KEY.startsWith("rk_live_");
if (isLive && !LIVE) {
  console.error("Clé LIVE détectée : relancez avec --live pour confirmer.");
  process.exit(2);
}
if (!isLive && LIVE) {
  console.error("--live demandé mais la clé est une clé de test.");
  process.exit(2);
}

const stripe = new Stripe(KEY, { apiVersion: "2026-04-22.dahlia" });
const log = (msg: string) => console.log(`${DRY ? "[simulation] " : ""}${msg}`);
console.log(`Compte Stripe en mode ${isLive ? "LIVE" : "test"}${DRY ? " (simulation)" : ""}\n`);

// Événements traités par src/app/api/stripe/webhook/route.ts
const WEBHOOK_EVENTS: Stripe.WebhookEndpointUpdateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "charge.refunded",
];

type PriceDef = {
  lookupKey: string;
  amountHT: number;
  interval?: "month" | "year";
  nickname: string;
};
type ProductDef = { key: string; name: string; description: string; prices: PriceDef[] };

const subscriptionProduct = (
  key: string,
  name: string,
  plan: { monthlyHT: number; yearlyHT: number; stripeLookupKey: { monthly: string; yearly: string } | null },
): ProductDef => ({
  key,
  name,
  description: `Abonnement WeSafe ${name} (prix HT, TVA 20 % en sus)`,
  prices: [
    {
      lookupKey: plan.stripeLookupKey?.monthly as string,
      amountHT: plan.monthlyHT,
      interval: "month",
      nickname: `${name} mensuel`,
    },
    {
      lookupKey: plan.stripeLookupKey?.yearly as string,
      amountHT: plan.yearlyHT,
      interval: "year",
      nickname: `${name} annuel`,
    },
  ],
});

const PRODUCTS: ProductDef[] = [
  ...PAID_COMPANY_PLAN_KEYS.map((k) =>
    subscriptionProduct(`company_${k}`, `Entreprise ${COMPANY_PLANS[k].label}`, COMPANY_PLANS[k]),
  ),
  ...PAID_CENTER_PLAN_KEYS.map((k) => subscriptionProduct(k, `Centre ${CENTER_PLANS[k].label}`, CENTER_PLANS[k])),
  {
    key: "lastminute_unit",
    name: "Crédit Last Minute",
    description: `1 crédit pour publier une annonce Last Minute, valable ${LAST_MINUTE.purchaseValidityMonths} mois`,
    prices: [
      { lookupKey: LAST_MINUTE.stripeLookupKey.unit, amountHT: LAST_MINUTE.unitHT, nickname: "Crédit à l'unité" },
    ],
  },
  {
    key: "lastminute_pack",
    name: `Pack de ${LAST_MINUTE.pack.credits} crédits Last Minute`,
    description: `${LAST_MINUTE.pack.credits} crédits Last Minute, valables ${LAST_MINUTE.purchaseValidityMonths} mois`,
    prices: [{ lookupKey: LAST_MINUTE.stripeLookupKey.pack, amountHT: LAST_MINUTE.pack.priceHT, nickname: "Pack" }],
  },
];

async function listAll<T>(iter: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const x of iter) out.push(x);
  return out;
}

// 1. TVA ------------------------------------------------------------------------
async function ensureTaxRate() {
  const rates = await listAll(stripe.taxRates.list({ active: true, limit: 100 }));
  const found = rates.find((r) => r.metadata?.wesafe_key === STRIPE_VAT_KEY);
  if (found) {
    if (found.percentage !== VAT_RATE * 100 || found.inclusive)
      throw new Error(`Taux ${found.id} incohérent avec la grille.`);
    log(`TVA : ${found.id} (${found.percentage} %) déjà en place`);
    return found.id;
  }
  log(`TVA : création du taux ${VAT_RATE * 100} % (France, hors prix)`);
  if (DRY) return "txr_simulation";
  const rate = await stripe.taxRates.create({
    display_name: "TVA",
    description: "TVA française 20 %",
    percentage: VAT_RATE * 100,
    inclusive: false,
    country: "FR",
    jurisdiction: "FR",
    tax_type: "vat",
    metadata: { wesafe_key: STRIPE_VAT_KEY },
  });
  return rate.id;
}

// 2. Produits et prix -------------------------------------------------------------
async function ensureProduct(def: ProductDef, products: Stripe.Product[]) {
  const found = products.find((p) => p.metadata?.wesafe_key === def.key);
  if (found) {
    if (found.name !== def.name || found.description !== def.description || !found.active) {
      log(`Produit « ${def.name} » : mise à jour`);
      if (!DRY) await stripe.products.update(found.id, { name: def.name, description: def.description, active: true });
    } else log(`Produit « ${def.name} » : à jour`);
    return found.id;
  }
  log(`Produit « ${def.name} » : création`);
  if (DRY) return `prod_simulation_${def.key}`;
  const created = await stripe.products.create({
    name: def.name,
    description: def.description,
    metadata: { wesafe_key: def.key },
  });
  return created.id;
}

function priceMatches(price: Stripe.Price, productId: string, def: PriceDef) {
  return (
    price.active &&
    (typeof price.product === "string" ? price.product : price.product.id) === productId &&
    price.currency === "eur" &&
    price.unit_amount === cents(def.amountHT) &&
    price.tax_behavior === "exclusive" &&
    (price.recurring?.interval ?? undefined) === def.interval &&
    (price.recurring?.interval_count ?? 1) === 1
  );
}

async function ensurePrice(productId: string, def: PriceDef) {
  const { data } = await stripe.prices.list({ lookup_keys: [def.lookupKey], limit: 1 });
  const current = data[0];
  if (current && priceMatches(current, productId, def)) {
    log(`  ${def.lookupKey} : ${def.amountHT} € HT — à jour (${current.id})`);
    return current.id;
  }
  log(
    `  ${def.lookupKey} : ${def.amountHT} € HT${def.interval ? ` / ${def.interval === "month" ? "mois" : "an"}` : ""} — ${current ? `remplace ${current.id}` : "création"}`,
  );
  if (DRY) return current?.id ?? `price_simulation_${def.lookupKey}`;
  const created = await stripe.prices.create({
    product: productId,
    currency: "eur",
    unit_amount: cents(def.amountHT),
    tax_behavior: "exclusive",
    nickname: def.nickname,
    lookup_key: def.lookupKey,
    transfer_lookup_key: true,
    ...(def.interval ? { recurring: { interval: def.interval } } : {}),
    metadata: { wesafe_key: def.lookupKey },
  });
  if (current?.active) await stripe.prices.update(current.id, { active: false });
  return created.id;
}

// 3. Anciens prix -----------------------------------------------------------------
async function archiveOldPrices(keep: Set<string>, productIds: string[]) {
  const legacy = Object.entries(process.env)
    .filter(([k, v]) => k.startsWith("STRIPE_PRICE_") && v?.trim())
    .map(([k, v]) => [k, (v as string).trim()] as const);
  for (const [name, id] of legacy) {
    if (keep.has(id)) continue;
    try {
      const price = await stripe.prices.retrieve(id);
      if (!price.active) continue;
      log(`Ancien prix ${id} (${name}, ${(price.unit_amount ?? 0) / 100} €) : archivé`);
      if (!DRY) await stripe.prices.update(id, { active: false });
    } catch {
      // absent de ce compte (autre mode)
    }
  }
  for (const product of productIds) {
    if (product.startsWith("prod_simulation")) continue;
    const prices = await listAll(stripe.prices.list({ product, active: true, limit: 100 }));
    for (const price of prices.filter((p) => !keep.has(p.id))) {
      log(`Prix ${price.id} (${price.lookup_key ?? "sans clé"}) du produit ${product} : archivé`);
      if (!DRY) await stripe.prices.update(price.id, { active: false });
    }
  }
}

// 4. Webhook ----------------------------------------------------------------------
async function ensureWebhookEvents() {
  const endpoints = await listAll(stripe.webhookEndpoints.list({ limit: 100 }));
  const endpoint = endpoints.find((e) => e.url === WEBHOOK_URL);
  if (!endpoint) {
    console.warn(
      `\n⚠ Aucun webhook ${WEBHOOK_URL} sur ce compte : créez-le dans Stripe (événements : ${WEBHOOK_EVENTS.join(", ")}).`,
    );
    return;
  }
  if (endpoint.enabled_events.includes("*")) {
    log(`Webhook ${endpoint.id} : tous les événements déjà envoyés`);
    return;
  }
  const missing = WEBHOOK_EVENTS.filter((e) => !endpoint.enabled_events.includes(e));
  if (!missing.length) {
    log(`Webhook ${endpoint.id} : événements à jour`);
    return;
  }
  log(`Webhook ${endpoint.id} : ajout de ${missing.join(", ")}`);
  if (!DRY) {
    await stripe.webhookEndpoints.update(endpoint.id, {
      enabled_events: [...endpoint.enabled_events, ...missing] as Stripe.WebhookEndpointUpdateParams.EnabledEvent[],
    });
  }
}

const taxRate = await ensureTaxRate();
const products = await listAll(stripe.products.list({ limit: 100 }));
const keep = new Set<string>();
const productIds: string[] = [];
for (const def of PRODUCTS) {
  const productId = await ensureProduct(def, products);
  productIds.push(productId);
  for (const price of def.prices) keep.add(await ensurePrice(productId, price));
}
await archiveOldPrices(keep, productIds);
await ensureWebhookEvents();

console.log(`\nTerminé. TVA : ${taxRate}. ${keep.size} prix actifs retrouvés par leur clé de recherche.`);
console.log(
  "Aucune variable STRIPE_PRICE_* n'est plus nécessaire (gardées seulement pour reconnaître d'anciens abonnements).",
);
