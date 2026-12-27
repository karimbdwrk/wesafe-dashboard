// Serveur uniquement : historique des paiements d'une entreprise ou d'un centre,
// d'après les factures Stripe (source de vérité : montants HT / TVA / TTC, PDF, remboursements).
import type Stripe from "stripe";

import { storedCenterCustomer } from "@/lib/stripe/center-billing";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

export type PaymentRow = {
  id: string;
  date: number;
  number: string | null;
  description: string;
  ht: number;
  tva: number;
  ttc: number;
  status: "paid" | "open" | "uncollectible" | "free";
  refunded: number;
  pdf: string | null;
  url: string | null;
};

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

async function customerOf(account: "company" | "center", accountId: string) {
  if (account === "center") return storedCenterCustomer(accountId);
  const { data } = await supabaseAdmin.from("companies").select("stripe_customer_id").eq("id", accountId).maybeSingle();
  if (!data?.stripe_customer_id) return null;
  try {
    const c = await stripe.customers.retrieve(data.stripe_customer_id);
    return c.deleted ? null : c.id;
  } catch {
    return null; // client d'un autre mode Stripe (test → live)
  }
}

/** Objet de la facture : ses lignes, sans le détail technique de Stripe. */
function describe(invoice: Stripe.Invoice) {
  const lines = invoice.lines.data.map((l) => l.description?.trim()).filter(Boolean) as string[];
  if (invoice.billing_reason === "subscription_update") return "Changement d'offre (prorata de la période en cours)";
  return lines.join(" · ") || invoice.description || "Paiement";
}

export async function paymentHistory(account: "company" | "center", accountId: string): Promise<PaymentRow[] | null> {
  const customer = await customerOf(account, accountId);
  if (!customer) return null;

  const [invoices, charges] = await Promise.all([
    stripe.invoices.list({ customer, limit: 100, expand: ["data.payments"] }),
    stripe.charges.list({ customer, limit: 100 }),
  ]);
  const refundedByIntent = new Map<string, number>();
  for (const c of charges.data) {
    const pi = idOf(c.payment_intent);
    if (pi && c.amount_refunded > 0) refundedByIntent.set(pi, (refundedByIntent.get(pi) ?? 0) + c.amount_refunded);
  }

  return invoices.data
    .filter((i) => i.status === "paid" || i.status === "open" || i.status === "uncollectible")
    .map((i) => {
      const pi = idOf(i.payments?.data[0]?.payment?.payment_intent);
      const refunded = Math.max(i.post_payment_credit_notes_amount ?? 0, pi ? (refundedByIntent.get(pi) ?? 0) : 0);
      const excl = i.total_excluding_tax ?? i.subtotal;
      return {
        id: i.id as string,
        date: i.status_transitions?.paid_at ?? i.created,
        number: i.number,
        description: describe(i),
        ht: excl,
        tva: i.total - excl,
        ttc: i.total,
        status: i.total === 0 && i.status === "paid" ? "free" : (i.status as PaymentRow["status"]),
        refunded,
        pdf: i.invoice_pdf ?? null,
        url: i.hosted_invoice_url ?? null,
      };
    });
}
