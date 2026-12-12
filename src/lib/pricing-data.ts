import { Megaphone, Zap } from "lucide-react";

/*
 * Formules entreprises (companies.subscription_status : standard, standard_plus, premium).
 * Alignées sur wesafe-app/app/subscription.jsx et la page /dashboard/billing : garder les trois identiques.
 */

export const PLANS = [
  {
    name: "Standard",
    price: "0 €",
    period: "/mois",
    monthly: 0,
    yearly: 0,
    sub: "Sans engagement · Gratuit pour toujours",
    highlight: false,
    badge: null,
    features: [
      { label: "3 offres publiées par mois", ok: true },
      { label: "Suivi des candidatures", ok: true },
      { label: "Support par email", ok: true },
      { label: "Annonces prioritaires", ok: false },
      { label: "Messagerie interne candidatures", ok: false },
      { label: "Badge entreprise vérifiée", ok: false },
      { label: "Génération de contrats", ok: false },
      { label: "Répertoire candidats", ok: false },
    ],
    cta: "Commencer gratuitement",
    ctaHref: "/auth/register?role=pro",
    ctaVariant: "outline",
  },
  {
    name: "Standard+",
    price: "19 €",
    period: "/mois TTC",
    monthly: 19,
    yearly: 199,
    sub: "ou 199 € TTC/an — économisez 13 %",
    highlight: true,
    badge: "Populaire",
    features: [
      { label: "Tout ce qui est inclus dans Standard", ok: true },
      { label: "10 offres publiées par mois", ok: true },
      { label: "Annonces prioritaires", ok: true },
      { label: "Messagerie interne candidatures", ok: true },
      { label: "Messagerie de support prioritaire", ok: true },
      { label: "Badge entreprise vérifiée", ok: true },
      { label: "Génération de contrats", ok: false },
      { label: "Répertoire candidats", ok: false },
    ],
    cta: "Choisir Standard+",
    ctaHref: "/auth/login?next=%2Fdashboard%2Fbilling",
    ctaVariant: "default",
  },
  {
    name: "Premium",
    price: "25 €",
    period: "/mois TTC",
    monthly: 25,
    yearly: 249,
    sub: "ou 249 € TTC/an — économisez 17 %",
    highlight: false,
    badge: null,
    features: [
      { label: "Tout ce qui est inclus dans Standard+", ok: true },
      { label: "Annonces illimitées", ok: true },
      { label: "Génération de contrats", ok: true },
      { label: "Répertoire candidats", ok: true },
      { label: "Annonces prioritaires", ok: true },
      { label: "Messagerie interne candidatures", ok: true },
      { label: "Messagerie de support prioritaire", ok: true },
      { label: "Badge entreprise vérifiée", ok: true },
    ],
    cta: "Choisir Premium",
    ctaHref: "/auth/login?next=%2Fdashboard%2Fbilling",
    ctaVariant: "outline",
  },
] as const;

/** Tableau comparatif de /tarifs (une ligne par fonctionnalité, valeurs Standard / Standard+ / Premium). */
export const COMPANY_COMPARE = [
  { label: "Offres publiées", values: ["3 par mois", "10 par mois", "Illimitées"] },
  { label: "Suivi des candidatures", values: [true, true, true] },
  { label: "Annonces prioritaires", values: [false, true, true] },
  { label: "Messagerie interne candidatures", values: [false, true, true] },
  { label: "Badge entreprise vérifiée", values: [false, true, true] },
  { label: "Génération de contrats", values: [false, false, true] },
  { label: "Répertoire candidats", values: [false, false, true] },
  { label: "Support", values: ["Email", "Prioritaire", "Prioritaire"] },
  { label: "Crédits Last Minute", values: ["En option", "En option", "En option"] },
] as const;

export const ADD_ONS = [
  {
    icon: Zap,
    name: "Pack Last Minute",
    desc: "10 crédits pour publier des annonces urgentes (délai < 7 jours). Valables 12 mois.",
    price: "30,00 € TTC",
    detail: "3,00 € / crédit",
    req: "Disponible sur toutes les formules",
  },
  {
    icon: Megaphone,
    name: "Sponsoring d'annonce",
    desc: "Mettez une annonce en avant dans les résultats de recherche et sur la page d'accueil.",
    price: "À partir de 9,99 € TTC",
    detail: "1 sem. · 2 sem. · 1 mois",
    req: "Disponible sur toutes les formules",
  },
] as const;

export const FAQ = [
  {
    q: "Les candidats doivent-ils payer quoi que ce soit ?",
    a: "Non, jamais. L'inscription, la consultation des offres, les candidatures et la messagerie sont entièrement gratuits pour les candidats. Aucune carte bancaire n'est demandée.",
  },
  {
    q: "Comment fonctionnent les crédits Last Minute ?",
    a: "Un crédit est consommé à chaque publication d'une annonce Last Minute (délai de mission < 7 jours). Les crédits achetés sont valables 12 mois et non transférables. Les crédits non utilisés à expiration sont perdus sans remboursement.",
  },
  {
    q: "Puis-je changer de formule à tout moment ?",
    a: "Oui. Vous pouvez passer à une formule supérieure à tout moment (prise d'effet immédiate, facturation au prorata). La rétrogradation prend effet à la prochaine date de renouvellement.",
  },
  {
    q: "Quelles sont les conditions d'engagement ?",
    a: "Aucun engagement pour les abonnements mensuels. L'abonnement annuel est payé en une fois et non remboursable, sauf dans les 14 jours (droit de rétractation légal). Les détails complets sont dans nos CGV.",
  },
  {
    q: "Comment réserver une formation ?",
    a: "Parcourez le catalogue des formations sur le site ou dans l'application, puis réservez votre place depuis l'application WeSafe. Le centre confirme votre réservation et vous réglez la formation directement auprès de lui, avec le financement de votre choix s'il l'accepte (CPF, France Travail, OPCO).",
  },
  {
    q: "Je suis un centre de formation ou un formateur, comment rejoindre WeSafe ?",
    a: "Un centre s'inscrit sur le site ou dans l'application WeSafe (« Centre de formation »), puis fait vérifier ses documents (NDA, K-bis, URSSAF, RC pro) ; la formule Standard est gratuite. Un formateur fait vérifier ses spécialités, puis rejoint un centre sur invitation ou postule à ses offres.",
  },
  {
    q: "Comment est géré le paiement ?",
    a: "Les paiements sont traités de manière sécurisée par Stripe (certifié PCI-DSS niveau 1). WeSafe ne stocke aucune donnée bancaire. Vous recevez une facture pour chaque transaction.",
  },
  {
    q: "Où trouver les détails complets sur les tarifs et conditions ?",
    a: "Toutes les conditions tarifaires, les modalités de paiement et les règles de remboursement sont détaillées dans nos Conditions Générales de Vente.",
  },
] as const;
