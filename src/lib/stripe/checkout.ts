// Serveur uniquement : options communes des sessions Stripe Checkout.
// Prix HT (tax_behavior: exclusive) + TVA 20 % (taux créé par scripts/stripe-setup.ts),
// adresse de facturation et numéro de TVA intracommunautaire facultatif sur la facture.
import type Stripe from "stripe";

import { BillingConfigError, vatTaxRateId } from "@/lib/billing/stripe-prices";

/** Options de facturation communes (client déjà créé). */
export const billingDetails = {
  billing_address_collection: "required",
  tax_id_collection: { enabled: true },
  customer_update: { name: "auto", address: "auto" },
} satisfies Partial<Stripe.Checkout.SessionCreateParams>;

/** Abonnement : TVA sur toutes les lignes, y compris après un changement de formule. */
export async function subscriptionTax(): Promise<Pick<Stripe.Checkout.SessionCreateParams, "subscription_data">> {
  return { subscription_data: { default_tax_rates: [await vatTaxRateId()] } };
}

type LineItem = NonNullable<Stripe.Checkout.SessionCreateParams["line_items"]>[number];

/** Paiement ponctuel : ligne taxée et facture émise. */
export async function taxedPayment(
  line: Omit<LineItem, "tax_rates">,
): Promise<Pick<Stripe.Checkout.SessionCreateParams, "line_items" | "invoice_creation">> {
  return { line_items: [{ ...line, tax_rates: [await vatTaxRateId()] }], invoice_creation: { enabled: true } };
}

/** Réponse d'erreur d'une route de paiement (configuration Stripe manquante = 503). */
export function checkoutError(route: string, err: unknown) {
  console.error(`[${route}] Erreur:`, err);
  const config = err instanceof BillingConfigError;
  return Response.json(
    {
      error: config
        ? "Paiement momentanément indisponible. Réessayez plus tard."
        : "Erreur lors de la création du paiement.",
    },
    { status: config ? 503 : 500 },
  );
}

/**
 * Où se fait le paiement :
 * - `embedded` (demandé par le site) : formulaire Stripe intégré à la page (`ui_mode: embedded_page`),
 *   Stripe renvoie sur `successUrl` une fois payé ; fermer le formulaire = annulation, gérée par la page ;
 * - sinon : page Stripe (ancien fonctionnement, gardé en repli).
 */
export function checkoutPage(
  embedded: unknown,
  successUrl: string,
  cancelUrl: string,
): Pick<Stripe.Checkout.SessionCreateParams, "locale" | "ui_mode" | "return_url" | "success_url" | "cancel_url"> {
  return embedded === true
    ? { locale: "fr", ui_mode: "embedded_page", return_url: successUrl }
    : { locale: "fr", success_url: successUrl, cancel_url: cancelUrl };
}

/** Réponse au navigateur : secret du formulaire intégré (+ page d'annulation), ou lien de la page Stripe. */
export function checkoutResponse(session: Stripe.Checkout.Session, cancelUrl: string) {
  if (session.ui_mode === "embedded_page" && session.client_secret) {
    const cancel = new URL(cancelUrl);
    return Response.json({ clientSecret: session.client_secret, cancelPath: `${cancel.pathname}${cancel.search}` });
  }
  return Response.json({ url: session.url });
}
