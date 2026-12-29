/**
 * Offres d'abonnement des centres de formation (training_centers.subscription_status).
 * Limites et droits : grille unique src/lib/billing/plans.ts (appliqués en base
 * par plan_limits). Ce fichier ne garde que les textes d'affichage ; prix HT.
 * Les limites portent sur les sessions publiées simultanément, les formateurs
 * rattachés et les offres de formateur publiées sur 30 jours glissants, jamais
 * sur les réservations.
 */

import { centerPlan, CENTER_PLANS as GRID, yearlyFreeMonths } from "@/lib/billing/plans";

/** Prix HT de la grille (null = gratuit) ; TTC calculé à l'affichage. */
const price = (key) => ({
  priceMonthly: GRID[key].monthlyHT || null,
  priceYearly: GRID[key].yearlyHT || null,
  highlight: GRID[key].popular,
});
const limit = (n, one, many) => (n == null ? many : `${n} ${one}`);

export const CENTER_PLANS = [
  {
    key: "center_standard",
    label: "Standard",
    subtitle: "Pour démarrer sur WeSafe",
    ...price("center_standard"),
    features: [
      limit(GRID.center_standard.maxActiveSessions, "sessions actives"),
      limit(GRID.center_standard.maxTrainers, "formateurs rattachés"),
      limit(GRID.center_standard.maxTrainerOffers30d, "offres de formateur sur 30 jours"),
      "Réservations illimitées",
      "Badge « Centre vérifié » une fois validé",
    ],
  },
  {
    key: "center_plus",
    label: "Plus",
    subtitle: "Pour les centres en croissance",
    ...price("center_plus"),
    features: [
      limit(GRID.center_plus.maxActiveSessions, "sessions actives"),
      limit(GRID.center_plus.maxTrainers, "formateurs rattachés"),
      limit(GRID.center_plus.maxTrainerOffers30d, "offres de formateur sur 30 jours"),
      "Rappels J-7 et J-1 aux inscrits",
      "Statistiques d'activité",
      "Messagerie avec les inscrits",
      "Liste d'émargement PDF",
      "Support WeSafe par messagerie",
    ],
  },
  {
    key: "center_premium",
    label: "Premium",
    subtitle: "Pour les centres qui veulent tout",
    ...price("center_premium"),
    features: [
      "Sessions et formateurs illimités",
      "Offres de formateur illimitées",
      "Mise en avant dans le catalogue",
      "Recyclages ciblés : vos sessions signalées aux candidats de votre région dont la carte expire",
      "Tous les avantages Plus",
    ],
  },
];

/** Offre d'un centre (Standard par défaut). */
export const getCenterPlan = (key) => CENTER_PLANS.find((p) => p.key === key) || CENTER_PLANS[0];

/** Statistiques d'activité de l'accueil centre : offres Plus et Premium. */
export const centerHasStats = (key) => centerPlan(key).stats;
/** Messagerie avec les inscrits et support par messagerie (Plus, Premium). */
export const centerHasMessaging = (key) => centerPlan(key).messaging;

/** Liste d'émargement PDF d'une session (Plus, Premium). */
export const centerHasAttendanceSheet = (key) => centerPlan(key).attendanceSheet;

/** Remise de l'abonnement annuel par rapport à 12 mensualités, en %. */
export const yearlyDiscount = (plan) =>
  plan.priceMonthly ? Math.round((1 - plan.priceYearly / (plan.priceMonthly * 12)) * 100) : 0;

/** Mois offerts par l'abonnement annuel. */
export const yearlyFreeMonthsOf = (plan) =>
  yearlyFreeMonths({ monthlyHT: plan.priceMonthly ?? 0, yearlyHT: plan.priceYearly ?? 0 });
