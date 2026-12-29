import { Megaphone, Zap } from "lucide-react";

import { euros, ht, htTtc, ttcOf } from "@/lib/billing/format";
import {
  CENTER_PLANS,
  COMPANY_PLAN_KEYS,
  COMPANY_PLANS,
  type CompanyPlanKey,
  LAST_MINUTE,
  SPONSORSHIP,
  yearlyFreeMonths,
} from "@/lib/billing/plans";

/*
 * Textes des formules entreprises (companies.subscription_status : standard, standard_plus, premium).
 * Prix, quotas et droits : grille unique src/lib/billing/plans.ts (prix HT, TTC calculé).
 * Règles appliquées : src/lib/company-plans.js (et wesafe-app/utils/companyPlan.js).
 * Chaque formule ne liste que ce qu'elle ajoute à la précédente (aucune répétition) ;
 * mêmes libellés dans wesafe-app/app/subscription.jsx, /dashboard/billing et les CGV.
 */

const P = COMPANY_PLANS;
const offers = (n: number | null) => (n == null ? "Offres illimitées" : `${n} offres publiées sur 30 jours`);
const PREMIUM_CREDITS = P.premium.monthlyLastMinuteCredits;
const C = CENTER_PLANS;
const LM_UNIT = LAST_MINUTE.unitHT;
const LM_PACK = LAST_MINUTE.pack;
const LM_PACK_UNIT = Math.round((LM_PACK.priceHT / LM_PACK.credits) * 100) / 100;
const SPONSOR_FROM = Math.min(...Object.values(SPONSORSHIP).map((s) => s.priceHT));
const centerYearly = (k: "center_plus" | "center_premium") => `${ht(C[k].monthlyHT)}/mois ou ${ht(C[k].yearlyHT)}/an`;

export const COMPANY_PLAN_FEATURES: Record<CompanyPlanKey, readonly string[]> = {
  standard: [offers(P.standard.maxJobs30d), "Suivi des candidatures", "Badge entreprise vérifiée", "Support par email"],
  standard_plus: [
    offers(P.standard_plus.maxJobs30d),
    "Annonces prioritaires",
    "Messagerie avec les candidats",
    "Répertoire des candidats scannés",
    "Support prioritaire",
  ],
  premium: [
    offers(P.premium.maxJobs30d),
    `${PREMIUM_CREDITS} crédits Last Minute offerts chaque mois`,
    "Génération et signature de contrats",
    "Annonces en tête des résultats",
  ],
};

/** Ligne d'introduction des formules payantes (« tout ce qui précède, plus : »). */
export const COMPANY_PLAN_INTRO: Record<CompanyPlanKey, string | null> = {
  standard: null,
  standard_plus: "Tout Standard, plus :",
  premium: "Tout Standard+, plus :",
};

const planFeatures = (key: CompanyPlanKey) => [
  ...(COMPANY_PLAN_INTRO[key] ? [{ label: COMPANY_PLAN_INTRO[key] as string, ok: true, intro: true }] : []),
  ...COMPANY_PLAN_FEATURES[key].map((label) => ({ label, ok: true, intro: false })),
];

/** Cartes des formules entreprises (prix HT ; le TTC est calculé à l'affichage). */
export const PLANS = COMPANY_PLAN_KEYS.map((key) => {
  const plan = P[key];
  const paid = plan.monthlyHT > 0;
  return {
    key,
    name: plan.label,
    monthlyHT: plan.monthlyHT,
    yearlyHT: plan.yearlyHT,
    freeMonths: yearlyFreeMonths(plan),
    highlight: plan.popular,
    badge: plan.popular ? "Populaire" : null,
    features: planFeatures(key),
    cta: paid ? `Choisir ${plan.label}` : "Commencer gratuitement",
    ctaHref: paid ? "/auth/login?next=%2Fdashboard%2Fbilling" : "/auth/register?role=pro",
  };
});

/** Tableau comparatif de /tarifs (une ligne par fonctionnalité, valeurs Standard / Standard+ / Premium). */
export const COMPANY_COMPARE = [
  {
    label: "Offres publiées (30 jours glissants)",
    values: COMPANY_PLAN_KEYS.map((k) => (P[k].maxJobs30d == null ? "Illimitées" : String(P[k].maxJobs30d))),
  },
  { label: "Suivi des candidatures", values: [true, true, true] },
  { label: "Scanner le QR code des candidats", values: [true, true, true] },
  { label: "Badge entreprise vérifiée", values: [true, true, true] },
  { label: "Annonces prioritaires", values: [false, true, "En tête"] },
  { label: "Messagerie avec les candidats", values: [false, true, true] },
  { label: "Répertoire des candidats scannés", values: [false, true, true] },
  { label: "Génération et signature de contrats", values: [false, false, true] },
  { label: "Support", values: ["Email", "Prioritaire", "Prioritaire"] },
  {
    label: "Crédits Last Minute",
    values: COMPANY_PLAN_KEYS.map((k) =>
      P[k].monthlyLastMinuteCredits ? `${P[k].monthlyLastMinuteCredits} / mois inclus` : "En option",
    ),
  },
];

export const ADD_ONS = [
  {
    icon: Zap,
    name: "Crédits Last Minute",
    desc: `Pour publier des annonces urgentes (délai < 7 jours), mises en avant auprès des agents disponibles. Valables ${LAST_MINUTE.purchaseValidityMonths} mois.`,
    price: `${ht(LM_PACK.priceHT)} les ${LM_PACK.credits}`,
    priceTtc: ttcOf(LM_PACK.priceHT),
    detail: `soit ${euros(LM_PACK_UNIT)} HT le crédit, ou ${ht(LM_UNIT)} à l'unité`,
    req: "Disponible sur toutes les formules",
  },
  {
    icon: Megaphone,
    name: "Sponsoring d'annonce",
    desc: "Mettez une annonce en avant dans les résultats de recherche et sur la page d'accueil.",
    price: `À partir de ${ht(SPONSOR_FROM)}`,
    priceTtc: ttcOf(SPONSOR_FROM),
    detail: Object.values(SPONSORSHIP)
      .map((s) => s.label)
      .join(" · "),
    req: "Disponible sur toutes les formules",
  },
];

/*
 * FAQ de /tarifs, groupée par public. Inspirée de wesafe-app/app/faq.jsx et faqpro.jsx
 * (formulée pour le site) : chiffres tirés de la grille (plans.ts), mêmes règles que les CGV.
 */
export const FAQ_GROUPS = [
  {
    title: "Entreprises",
    items: [
      {
        q: "Combien d'offres puis-je publier ?",
        a: `Cela dépend de votre formule : ${P.standard.maxJobs30d} offres avec Standard (gratuit), ${P.standard_plus.maxJobs30d} avec Standard+ et un nombre illimité avec Premium. Le quota se calcule sur les 30 derniers jours, annonces Last Minute comprises ; un brouillon ne compte pas.`,
      },
      {
        q: "Que m'apportent Standard+ et Premium ?",
        a: `Standard+ (${htTtc(P.standard_plus.monthlyHT)} par mois) met vos offres en avant dans les résultats (annonces prioritaires), ouvre la messagerie avec les candidats, le répertoire des candidats que vous avez scannés par QR code et le support prioritaire. Premium (${htTtc(P.premium.monthlyHT)} par mois) ajoute les offres illimitées, ${PREMIUM_CREDITS} crédits Last Minute offerts chaque mois, la génération de contrats (signature et tampon de l'entreprise inclus, signature électronique par le candidat) et place vos annonces en tête des résultats. Sans contrat généré, vous confirmez simplement la mission au candidat retenu. Le badge entreprise vérifiée est accordé à toute entreprise validée, quelle que soit sa formule.`,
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
        a: `Aucun engagement pour les abonnements mensuels. L'abonnement annuel est payé en une fois pour 12 mois (${yearlyFreeMonths(P.premium)} mois offerts par rapport au mensuel) et n'est pas remboursable, sauf dans les 14 jours (droit de rétractation légal). Les détails sont dans nos CGV.`,
      },
      {
        q: "Comment fonctionnent les annonces Last Minute ?",
        a: `Ce sont des missions urgentes (début dans moins de 7 jours) mises en avant dans l'onglet Last Minute des candidats. Chaque publication consomme 1 crédit : ${ht(LM_UNIT)} à l'unité ou ${ht(LM_PACK.priceHT)} le pack de ${LM_PACK.credits} (${euros(LM_PACK_UNIT)} HT le crédit), valables ${LAST_MINUTE.purchaseValidityMonths} mois, sur toutes les formules. Premium inclut ${PREMIUM_CREDITS} crédits par mois, remis à ${PREMIUM_CREDITS} au début de chaque mois d'abonnement (non cumulables) et utilisés en premier.`,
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
        a: `Standard (gratuit) permet ${C.center_standard.maxActiveSessions} sessions publiées en même temps, ${C.center_standard.maxTrainers} formateurs rattachés et ${C.center_standard.maxTrainerOffers30d} offres de recrutement de formateur sur 30 jours glissants. Plus (${centerYearly("center_plus")}) passe à ${C.center_plus.maxActiveSessions} sessions et ${C.center_plus.maxTrainers} formateurs, ${C.center_plus.maxTrainerOffers30d} offres de formateur, et ajoute les rappels J-7 et J-1 aux inscrits, les statistiques, la messagerie avec les inscrits et la liste d'émargement PDF de chaque session. Premium (${centerYearly("center_premium")}) lève toutes les limites, y compris sur les offres de formateur, met vos formations en avant dans le catalogue et les signale aux candidats de votre région dont la carte CNAPS, le SSIAP ou le SST arrive à échéance (sans jamais vous transmettre leurs coordonnées). Les réservations sont illimitées sur toutes les formules, et le badge « Centre vérifié » est accordé à tout centre validé.`,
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
