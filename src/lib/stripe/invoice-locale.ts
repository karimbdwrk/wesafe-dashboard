// Serveur uniquement : langue des factures, reçus et e-mails Stripe des clients WeSafe.
import { stripe } from "@/lib/stripe/stripe";

/** Factures en français (lignes de prorata « Temps restant sur… », reçus, PDF). */
export const INVOICE_LOCALES = ["fr-FR"];

/**
 * Client créé avant la règle (ou ailleurs que sur le site) : langue posée au prochain paiement
 * ou changement d'offre. Sans effet si une langue est déjà choisie ; une erreur ne bloque rien.
 */
export async function frenchInvoices(customerId: string | null | undefined) {
  if (!customerId) return;
  try {
    const customer = await stripe.customers.retrieve(customerId);
    if (!customer.deleted && !customer.preferred_locales?.length) {
      await stripe.customers.update(customerId, { preferred_locales: INVOICE_LOCALES });
    }
  } catch (err) {
    console.error("[invoice-locale]", err);
  }
}
