// Pays proposés pour l'adresse de facturation et type de numéro de TVA attendu par Stripe.
export const BILLING_COUNTRIES = [
  { code: "FR", name: "France" },
  { code: "BE", name: "Belgique" },
  { code: "LU", name: "Luxembourg" },
  { code: "CH", name: "Suisse" },
  { code: "MC", name: "Monaco" },
  { code: "DE", name: "Allemagne" },
  { code: "ES", name: "Espagne" },
  { code: "IT", name: "Italie" },
  { code: "NL", name: "Pays-Bas" },
  { code: "PT", name: "Portugal" },
  { code: "GB", name: "Royaume-Uni" },
];

/** Type Stripe du numéro de TVA selon le pays (TVA intracommunautaire par défaut, Monaco compris). */
export const vatIdType = (country) => (country === "CH" ? "ch_vat" : country === "GB" ? "gb_vat" : "eu_vat");

/** « fr 12 345 678 901 » → « FR12345678901 » */
export const normalizeVat = (value) => value.replace(/[\s.-]/g, "").toUpperCase();
