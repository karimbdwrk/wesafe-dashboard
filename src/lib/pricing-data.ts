import { Megaphone, Zap } from "lucide-react";

/*
 * Formules entreprises (companies.subscription_status : standard, standard_plus, premium).
 * Règles appliquées : src/lib/company-plans.js (et wesafe-app/utils/companyPlan.js).
 * Chaque formule ne liste que ce qu'elle ajoute à la précédente (aucune répétition) ;
 * mêmes libellés dans wesafe-app/app/subscription.jsx, /dashboard/billing et les CGV.
 */

export const COMPANY_PLAN_FEATURES = {
  standard: ["3 offres publiées par mois", "Suivi des candidatures", "Support par email"],
  standard_plus: [
    "10 offres publiées par mois",
    "Annonces prioritaires",
    "Messagerie avec les candidats",
    "Répertoire des candidats scannés",
    "Badge entreprise vérifiée",
    "Support prioritaire",
  ],
  premium: ["Offres illimitées", "Génération et signature de contrats", "Annonces en tête des résultats"],
} as const;

/** Ligne d'introduction des formules payantes (« tout ce qui précède, plus : »). */
export const COMPANY_PLAN_INTRO = {
  standard: null,
  standard_plus: "Tout Standard, plus :",
  premium: "Tout Standard+, plus :",
} as const;

const planFeatures = (key: keyof typeof COMPANY_PLAN_FEATURES) => [
  ...(COMPANY_PLAN_INTRO[key] ? [{ label: COMPANY_PLAN_INTRO[key] as string, ok: true, intro: true }] : []),
  ...COMPANY_PLAN_FEATURES[key].map((label) => ({ label, ok: true, intro: false })),
];

export const PLANS = [
  {
    key: "standard",
    name: "Standard",
    price: "0 €",
    period: "/mois",
    monthly: 0,
    yearly: 0,
    sub: "Sans engagement · Gratuit pour toujours",
    highlight: false,
    badge: null,
    features: planFeatures("standard"),
    cta: "Commencer gratuitement",
    ctaHref: "/auth/register?role=pro",
    ctaVariant: "outline",
  },
  {
    key: "standard_plus",
    name: "Standard+",
    price: "19 €",
    period: "/mois TTC",
    monthly: 19,
    yearly: 199,
    sub: "ou 199 € TTC/an — économisez 13 %",
    highlight: true,
    badge: "Populaire",
    features: planFeatures("standard_plus"),
    cta: "Choisir Standard+",
    ctaHref: "/auth/login?next=%2Fdashboard%2Fbilling",
    ctaVariant: "default",
  },
  {
    key: "premium",
    name: "Premium",
    price: "25 €",
    period: "/mois TTC",
    monthly: 25,
    yearly: 249,
    sub: "ou 249 € TTC/an — économisez 17 %",
    highlight: false,
    badge: null,
    features: planFeatures("premium"),
    cta: "Choisir Premium",
    ctaHref: "/auth/login?next=%2Fdashboard%2Fbilling",
    ctaVariant: "outline",
  },
] as const;

/** Tableau comparatif de /tarifs (une ligne par fonctionnalité, valeurs Standard / Standard+ / Premium). */
export const COMPANY_COMPARE = [
  { label: "Offres publiées", values: ["3 par mois", "10 par mois", "Illimitées"] },
  { label: "Suivi des candidatures", values: [true, true, true] },
  { label: "Scanner le QR code des candidats", values: [true, true, true] },
  { label: "Annonces prioritaires", values: [false, true, "En tête"] },
  { label: "Messagerie avec les candidats", values: [false, true, true] },
  { label: "Répertoire des candidats scannés", values: [false, true, true] },
  { label: "Badge entreprise vérifiée", values: [false, true, true] },
  { label: "Génération et signature de contrats", values: [false, false, true] },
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

/*
 * FAQ de /tarifs, groupée par public. Inspirée de wesafe-app/app/faq.jsx et faqpro.jsx
 * (formulée pour le site) : garder les chiffres alignés sur PLANS, ADD_ONS et les CGV.
 */
export const FAQ_GROUPS = [
  {
    title: "Entreprises",
    items: [
      {
        q: "Combien d'offres puis-je publier ?",
        a: "Cela dépend de votre formule : 3 offres par mois avec Standard (gratuit), 10 par mois avec Standard+ et un nombre illimité avec Premium. Le quota se calcule sur les 30 derniers jours, annonces Last Minute comprises.",
      },
      {
        q: "Que m'apportent Standard+ et Premium ?",
        a: "Standard+ met vos offres en avant dans les résultats (annonces prioritaires), ouvre la messagerie avec les candidats, le répertoire des candidats que vous avez scannés par QR code, le badge entreprise vérifiée et le support prioritaire. Premium ajoute les offres illimitées, la génération de contrats (signature et tampon de l'entreprise inclus, signature électronique par le candidat) et place vos annonces en tête des résultats. Sans contrat généré, vous confirmez simplement la mission au candidat retenu.",
      },
      {
        q: "Comment souscrire ou changer de formule ?",
        a: "Les abonnements se gèrent uniquement sur wesafeapp.fr, depuis la page Facturation de votre espace entreprise ; dans l'application, « Abonnement » vous y conduit. Le passage à une formule supérieure prend effet immédiatement, au prorata. Une formule inférieure s'applique à la prochaine date de renouvellement.",
      },
      {
        q: "Comment résilier mon abonnement ?",
        a: "Depuis la page Facturation de votre espace entreprise sur le site. La résiliation prend effet à la fin de la période déjà payée (à l'échéance annuelle pour un abonnement annuel) : vous gardez les fonctionnalités de votre formule jusqu'à cette date, puis passez automatiquement à Standard, gratuit.",
      },
      {
        q: "Quelles sont les conditions d'engagement ?",
        a: "Aucun engagement pour les abonnements mensuels. L'abonnement annuel est payé en une fois pour 12 mois et n'est pas remboursable, sauf dans les 14 jours (droit de rétractation légal). Les détails sont dans nos CGV.",
      },
      {
        q: "Comment fonctionnent les annonces Last Minute ?",
        a: "Ce sont des missions urgentes (début dans moins de 7 jours) mises en avant dans l'onglet Last Minute des candidats. Chaque publication consomme 1 crédit : le pack de 10 crédits coûte 30 € (3 € l'annonce), ou 5 € à l'unité. Les crédits sont disponibles sur toutes les formules et valables 12 mois.",
      },
      {
        q: "Que faut-il pour publier ma première offre ?",
        a: "Un compte entreprise validé : logo, description, adresse, SIRET, représentant légal, extrait K-bis de moins de 3 mois, signature et tampon. Notre équipe vérifie le dossier sous 24 à 48 heures ouvrées et vous prévient dès qu'il est validé.",
      },
    ],
  },
  {
    title: "Centres de formation",
    items: [
      {
        q: "Je suis un centre de formation ou un formateur, comment rejoindre WeSafe ?",
        a: "Un centre s'inscrit sur le site ou dans l'application WeSafe (« Centre de formation »), puis fait vérifier ses documents (NDA, K-bis, URSSAF, RC pro) ; la formule Standard est gratuite. Un formateur fait vérifier ses spécialités, puis rejoint un centre sur invitation ou postule à ses offres.",
      },
      {
        q: "Quelle formule choisir pour mon centre ?",
        a: "Standard (gratuit) permet 3 sessions publiées en même temps, 3 formateurs rattachés et 3 offres de recrutement de formateur sur 30 jours glissants. Plus (39 €/mois ou 390 €/an) passe à 15 sessions et 15 formateurs, 10 offres de formateur, et ajoute le badge « Centre vérifié », les rappels J-7 et J-1 aux inscrits, les statistiques et la liste d'émargement PDF de chaque session. Premium (79 €/mois ou 790 €/an) lève toutes les limites, y compris sur les offres de formateur, met vos formations en avant dans le catalogue et les signale aux candidats proches dont la carte CNAPS, le SSIAP ou le SST arrive à échéance (sans jamais vous transmettre leurs coordonnées). Les réservations sont illimitées sur toutes les formules.",
      },
      {
        q: "WeSafe prend-il une commission sur les réservations ?",
        a: "Non. Les inscrits règlent la formation directement auprès du centre : seul l'abonnement est payant. Il se souscrit et se modifie sur wesafeapp.fr, depuis la page Abonnement de l'espace centre.",
      },
    ],
  },
  {
    title: "Candidats",
    items: [
      {
        q: "Les candidats doivent-ils payer quoi que ce soit ?",
        a: "Non, jamais. L'inscription, la vérification du profil, les candidatures, les contrats et la messagerie sont gratuits pour les candidats. Aucune carte bancaire n'est demandée.",
      },
      {
        q: "WeSafe gère-t-il le paiement des missions ?",
        a: "Non. La rémunération se règle directement entre le candidat et l'entreprise. WeSafe s'occupe de la mise en relation et des contrats de mission.",
      },
      {
        q: "Comment réserver une formation ?",
        a: "Parcourez le catalogue des formations sur le site ou dans l'application, puis réservez votre place depuis l'application WeSafe. Le centre confirme votre réservation et vous réglez la formation directement auprès de lui, avec le financement de votre choix s'il l'accepte (CPF, France Travail, OPCO).",
      },
    ],
  },
  {
    title: "Paiement et factures",
    items: [
      {
        q: "Comment est géré le paiement ?",
        a: "Les paiements sont traités par Stripe (certifié PCI-DSS niveau 1) : WeSafe ne stocke aucune donnée bancaire. Une facture est émise pour chaque paiement et reste disponible depuis la page Facturation de votre espace.",
      },
      {
        q: "Où trouver les conditions complètes ?",
        a: "Les conditions tarifaires, les modalités de paiement et les règles de remboursement sont détaillées dans nos Conditions générales de vente. Pour toute autre question, écrivez-nous depuis la page Contact : nous répondons sous 24 heures ouvrées.",
      },
    ],
  },
] as const;

/** Liste à plat (JSON-LD FAQPage). */
export const FAQ: readonly { q: string; a: string }[] = FAQ_GROUPS.flatMap(
  (g): readonly { q: string; a: string }[] => g.items,
);

/** Questions affichées dans la FAQ de l'accueil (FaqSection) et reprises telles quelles dans son JSON-LD FAQPage. */
const HOME_FAQ_QUESTIONS = [
  "Les candidats doivent-ils payer quoi que ce soit ?",
  "Comment réserver une formation ?",
  "Que faut-il pour publier ma première offre ?",
  "Comment fonctionnent les annonces Last Minute ?",
  "Je suis un centre de formation ou un formateur, comment rejoindre WeSafe ?",
  "WeSafe prend-il une commission sur les réservations ?",
];

export const HOME_FAQ = HOME_FAQ_QUESTIONS.map((q) => FAQ.find((f) => f.q === q)).filter(
  (f): f is (typeof FAQ)[number] => !!f,
);
