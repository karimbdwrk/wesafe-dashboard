import type Stripe from "stripe";

/**
 * Ligne d'abonnement qui donne la formule d'une facture. Une facture de
 * changement d'offre au prorata contient d'abord le remboursement de l'ancienne
 * formule (montant négatif), puis la nouvelle : on retient la ligne à prix
 * dont le montant est le plus élevé.
 */
export function planLineOf(invoice: Stripe.Invoice): Stripe.InvoiceLineItem | undefined {
  const priced = invoice.lines.data.filter((l) => l.pricing?.price_details?.price);
  if (!priced.length) return invoice.lines.data[0];
  return priced.reduce((best, l) => (l.amount > best.amount ? l : best));
}
