/*
 * Affichage des prix de la grille (src/lib/billing/plans.ts) : prix HT en avant,
 * TTC calculé (TVA 20 %) en plus petit. Aucun montant écrit à la main ailleurs.
 */
import { ttc } from "./plans";

/** 39 → « 39 € », 11.99 → « 11,99 € » (espace insécable). */
export const euros = (n: number) =>
  `${n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}\u00a0€`;

/** « 39 € HT » */
export const ht = (n: number) => `${euros(n)} HT`;

/** « 46,80 € TTC » (depuis un prix HT) */
export const ttcOf = (n: number) => `${euros(ttc(n))} TTC`;

/** « 39 € HT (46,80 € TTC) » : pour les textes (FAQ, CGV, e-mails). */
export const htTtc = (n: number) => `${ht(n)} (${ttcOf(n)})`;
