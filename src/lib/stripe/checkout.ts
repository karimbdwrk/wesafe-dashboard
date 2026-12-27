// Serveur uniquement : options communes des sessions Stripe Checkout.
// Prix HT (tax_behavior: exclusive) + TVA 20 % (taux créé par scripts/stripe-setup.ts),
// adresse de facturation et numéro de TVA intracommunautaire facultatif sur la facture.
import type Stripe from "stripe";

import { BillingConfigError, vatTaxRateId } from "@/lib/billing/stripe-prices";
import { frenchInvoices } from "@/lib/stripe/invoice-locale";
import { stripe } from "@/lib/stripe/stripe";
import { supabaseAdmin } from "@/lib/supabase/supabaseAdmin";

/** Options de facturation communes (client déjà créé) : à étendre dans toutes les sessions. */
export const billingDetails = {
  billing_address_collection: "required",
  tax_id_collection: { enabled: true },
  customer_update: { name: "auto", address: "auto" },
  // Moyens de paiement retirés du formulaire, quels que soient les réglages du compte Stripe
  excluded_payment_method_types: ["klarna", "bancontact", "eps"],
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
 * - `elements` (demandé par le site) : page de paiement du site (/dashboard/paiement), formulaire
 *   entièrement à nous, Stripe ne fournit que le champ de paiement (`ui_mode: elements`) ;
 *   une fois payé, Stripe renvoie sur `successUrl` ; « Retour » = annulation, gérée par la page ;
 * - sinon : page Stripe (ancien fonctionnement, gardé en repli).
 */
export function checkoutPage(
  elements: unknown,
  successUrl: string,
  cancelUrl: string,
): Pick<Stripe.Checkout.SessionCreateParams, "locale" | "ui_mode" | "return_url" | "success_url" | "cancel_url"> {
  return elements === true
    ? { locale: "fr", ui_mode: "elements", return_url: successUrl }
    : { locale: "fr", success_url: successUrl, cancel_url: cancelUrl };
}

/**
 * Paiement lancé depuis l'app mobile (page /paiement-app, ouverte dans une feuille de l'app) :
 * Stripe revient sur /paiement-app/retour, qui rend la main à l'app et ferme la feuille.
 * `purchase` : achat concerné, renvoyé à l'app (abonnement, credits, sponsoring…).
 */
export function appCheckoutUrls(
  appUrl: string,
  app: unknown,
  purchase: string,
  urls: { successUrl: string; cancelUrl: string },
): { successUrl: string; cancelUrl: string } {
  if (app !== true) return urls;
  const back = `${appUrl}/paiement-app/retour?achat=${encodeURIComponent(purchase)}`;
  return { successUrl: `${back}&statut=ok`, cancelUrl: `${back}&statut=annule` };
}

/** Compte qui paie : sa fiche sert à préremplir l'adresse de facturation. */
export type PayingAccount = { table: "companies" | "training_centers"; id: string };

type BillingDefaults = {
  name: string | null;
  address: { line1: string; line2: string | null; postal_code: string; city: string; country: string } | null;
};

/** Coordonnées déjà connues : client Stripe (paiements précédents), sinon fiche du compte. */
async function billingDefaults(session: Stripe.Checkout.Session, account?: PayingAccount): Promise<BillingDefaults> {
  const out: BillingDefaults = { name: null, address: null };
  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
  if (customerId) {
    try {
      const customer = await stripe.customers.retrieve(customerId);
      if (!customer.deleted) {
        out.name = customer.name ?? null;
        const a = customer.address;
        if (a?.line1 && a.postal_code && a.city) {
          out.address = {
            line1: a.line1,
            line2: a.line2 ?? null,
            postal_code: a.postal_code,
            city: a.city,
            country: a.country ?? "FR",
          };
        }
      }
    } catch {
      // préremplissage facultatif
    }
  }
  if (account && (!out.address || !out.name)) {
    const { data } = await supabaseAdmin
      .from(account.table)
      .select("name, street, address_complement, postcode, city")
      .eq("id", account.id)
      .maybeSingle();
    out.name ??= data?.name ?? null;
    if (!out.address && data?.street && data.postcode && data.city) {
      out.address = {
        line1: data.street,
        line2: data.address_complement ?? null,
        postal_code: data.postcode,
        city: data.city,
        country: "FR",
      };
    }
  }
  return out;
}

/**
 * Réponse au navigateur : secret de la session + page d'annulation + coordonnées connues
 * (page de paiement du site), ou lien de la page Stripe.
 */
export async function checkoutResponse(session: Stripe.Checkout.Session, cancelUrl: string, account?: PayingAccount) {
  await frenchInvoices(typeof session.customer === "string" ? session.customer : session.customer?.id);
  if (session.ui_mode === "elements" && session.client_secret) {
    const cancel = new URL(cancelUrl);
    return Response.json({
      clientSecret: session.client_secret,
      cancelPath: `${cancel.pathname}${cancel.search}`,
      defaults: await billingDefaults(session, account),
    });
  }
  return Response.json({ url: session.url });
}
