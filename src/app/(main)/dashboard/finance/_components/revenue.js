/**
 * Revenus du site : transactions des entreprises (table transactions) et
 * abonnements des centres de formation (table training_center_transactions).
 *
 * Le webhook Stripe écrit transaction_type "subscription" / "payment" (avec
 * event_type) alors que les anciens paiements in-app utilisaient des types
 * détaillés ("subscription_premium_monthly", "sponsorhip_purchase_one_week"…) :
 * les deux formats sont reconnus.
 */
import { supabase } from "@/lib/supabase/supabaseClient";

export const REVENUE_CATEGORIES = {
  subscriptions: "Abonnements entreprises",
  credits: "Crédits & Last Minute",
  sponsorships: "Annonces sponsorisées",
  centers: "Centres de formation",
};

/** Catégorie de revenu d'une transaction, null si ce n'est pas un encaissement. */
export function revenueCategory(t) {
  if (isGift(t)) return null;
  if (t._source === "center") return "centers";
  const type = t.transaction_type ?? "";
  if (type === "subscription" || type.startsWith("subscription_")) return "subscriptions";
  if (type.startsWith("sponsorhip_purchase") || t.event_type === "sponsored_job_payment") return "sponsorships";
  if (type === "credit_purchase" || type === "job_post_oneshot" || t.event_type === "last_minute_oneshot_payment") {
    return "credits";
  }
  return null;
}

export const sumRevenue = (rows, category) =>
  rows
    .filter((r) => (category ? revenueCategory(r) === category : revenueCategory(r) !== null))
    .reduce((acc, r) => acc + (Number(r.amount) || 0), 0);

async function fetchAll(table, columns) {
  const PAGE_SIZE = 1000;
  let rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error(`[finance] ${table} :`, error);
      break;
    }
    rows = rows.concat(data ?? []);
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Toutes les transactions (entreprises + centres), avec le nom du client, triées par date. */
export async function loadFinanceTransactions() {
  const [companyRows, centerRows] = await Promise.all([
    fetchAll(
      "transactions",
      "id, created_at, amount, credits_added, currency, transaction_type, event_type, description, company_id",
    ),
    fetchAll(
      "training_center_transactions",
      "id, created_at, amount, currency, plan, billing_cycle, description, center_id",
    ),
  ]);

  const companyIds = [...new Set(companyRows.map((r) => r.company_id).filter(Boolean))];
  const centerIds = [...new Set(centerRows.map((r) => r.center_id).filter(Boolean))];
  const [{ data: companies }, { data: centers }] = await Promise.all([
    companyIds.length
      ? supabase.from("companies").select("id, name, logo_url").in("id", companyIds)
      : Promise.resolve({ data: [] }),
    centerIds.length
      ? supabase.from("training_centers").select("id, name, logo_url").in("id", centerIds)
      : Promise.resolve({ data: [] }),
  ]);
  const client = (list) =>
    Object.fromEntries((list ?? []).map((c) => [c.id, { name: c.name || "—", avatar: c.logo_url }]));
  const companyById = client(companies);
  const centerById = client(centers);

  return [
    ...companyRows.map((t) => ({ ...t, _source: "company", _company: companyById[t.company_id] ?? null })),
    ...centerRows.map((t) => ({
      ...t,
      _source: "center",
      transaction_type: "center_subscription",
      credits_added: 0,
      _company: centerById[t.center_id] ?? null,
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

const TRANSACTION_LABELS = {
  credit_purchase: "Pack de crédits",
  job_post_oneshot: "Publication d'offre",
  subscription_standard_plus_monthly: "Standard+ mensuel",
  subscription_premium_monthly: "Premium mensuel",
  subscription_standard_plus_annual: "Standard+ annuel",
  subscription_premium_annual: "Premium annuel",
  sponsorhip_purchase_one_week: "Sponsoring 1 semaine",
  sponsorhip_purchase_two_week: "Sponsoring 2 semaines",
  sponsorhip_purchase_one_month: "Sponsoring 1 mois",
  subscription: "Abonnement",
  credit_usage: "Crédit utilisé",
};

const PAYMENT_EVENT_LABELS = {
  sponsored_job_payment: "Sponsoring",
  last_minute_oneshot_payment: "Last Minute à l'unité",
};

const CENTER_PLAN_LABELS = { center_plus: "Plus", center_premium: "Premium", center_standard: "Standard" };
const CYCLE_LABELS = { monthly: "mensuel", annual: "annuel", yearly: "annuel" };

/** Geste commercial (/api/admin/gifts) : journalisé à 0 €, hors revenus. */
export const isGift = (t) =>
  t.transaction_type === "gift" || (t._source === "center" && (t.description ?? "").startsWith("Offert : "));

/** Libellé lisible d'une transaction (entreprise ou centre) ; montant négatif = remboursement. */
export function transactionLabel(t) {
  // « Offert : 3 mois Premium par x@y.fr » → « Offert · 3 mois Premium »
  if (isGift(t)) return `Offert · ${(t.description ?? "").replace(/^Offert : /, "").replace(/ par \S+@\S+$/, "")}`;
  if (Number(t.amount) < 0) return `Remboursement · ${baseLabel(t).toLowerCase()}`;
  return baseLabel(t);
}

function baseLabel(t) {
  if (t._source === "center") {
    const plan = CENTER_PLAN_LABELS[t.plan];
    return ["Abonnement centre", plan, CYCLE_LABELS[t.billing_cycle]].filter(Boolean).join(" ");
  }
  if (t.transaction_type === "payment") return PAYMENT_EVENT_LABELS[t.event_type] ?? "Paiement";
  return TRANSACTION_LABELS[t.transaction_type] ?? t.transaction_type ?? "Transaction";
}
