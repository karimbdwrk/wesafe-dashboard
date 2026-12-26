/**
 * Offres d'abonnement des centres de formation (training_centers.subscription_status).
 * Limites et droits : grille unique src/lib/billing/plans.ts (appliqués en base
 * par plan_limits). Ce fichier ne garde que les textes d'affichage.
 * Les limites portent sur les sessions publiées simultanément, les formateurs
 * rattachés et les offres de formateur publiées sur 30 jours glissants, jamais
 * sur les réservations.
 */

import { centerPlan } from "@/lib/billing/plans";

export const CENTER_PLANS = [
  {
    key: "center_standard",
    label: "Standard",
    subtitle: "Pour démarrer sur WeSafe",
    priceMonthly: null,
    priceYearly: null,
    features: [
      "3 sessions actives",
      "3 formateurs rattachés",
      "3 offres de formateur sur 30 jours",
      "Réservations illimitées",
    ],
  },
  {
    key: "center_plus",
    label: "Plus",
    subtitle: "Pour les centres en croissance",
    priceMonthly: 39,
    priceYearly: 390,
    highlight: true,
    features: [
      "15 sessions actives",
      "15 formateurs rattachés",
      "10 offres de formateur sur 30 jours",
      "Badge « Centre vérifié »",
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
    priceMonthly: 79,
    priceYearly: 790,
    features: [
      "Sessions et formateurs illimités",
      "Offres de formateur illimitées",
      "Mise en avant dans le catalogue",
      "Recyclages ciblés : vos sessions signalées aux candidats proches",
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

/** Remise de l'abonnement annuel par rapport à 12 mensualités. */
export const yearlyDiscount = (plan) =>
  plan.priceMonthly ? Math.round((1 - plan.priceYearly / (plan.priceMonthly * 12)) * 100) : 0;
