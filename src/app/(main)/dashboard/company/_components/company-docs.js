import { COMPANY_PLAN_KEYS, COMPANY_PLANS } from "@/lib/billing/plans";
import { formatSiret as formatSiretDigits } from "@/lib/training/center";

/*
 * Documents de l'entreprise (K-BIS, signature, tampon) et état du compte,
 * partagés par « Mon entreprise » et « Mes documents ».
 */

export const COMPANY_STATUS = {
  active: { label: "Compte actif", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  pending: { label: "En attente de validation", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  rejected: { label: "Refusé", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
  suspended: { label: "Suspendu", className: "bg-muted text-muted-foreground" },
};

export const DOC_STATUS = {
  verified: { label: "Vérifié", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  pending: { label: "En cours de vérification", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  rejected: { label: "Refusé", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
  missing: { label: "À fournir", className: "bg-muted text-muted-foreground" },
};

export const PLAN_LABEL = Object.fromEntries(COMPANY_PLAN_KEYS.map((k) => [k, COMPANY_PLANS[k].label]));

/** Statut d'un document : un refus prime, sinon fichier présent = vérifié ou en attente, sinon à fournir. */
function docStatus(url, status) {
  if (status === "rejected") return "rejected";
  if (!url) return "missing";
  return status === "verified" ? "verified" : "pending";
}

/** Les trois documents de l'entreprise, dans l'ordre d'affichage. */
export function companyDocuments(company) {
  return [
    {
      key: "kbis",
      title: "Extrait K-BIS",
      short: "K-BIS",
      url: company.kbis_url,
      status: docStatus(company.kbis_url, company.kbis_verification_status),
      app: false,
    },
    {
      key: "signature",
      title: "Signature du représentant légal",
      short: "Signature",
      url: company.signature_url,
      status: docStatus(company.signature_url, company.signature_status),
      app: true,
    },
    {
      key: "stamp",
      title: "Tampon de l'entreprise",
      short: "Tampon",
      url: company.stamp_url,
      status: docStatus(company.stamp_url, company.stamp_status),
      app: true,
    },
  ];
}

/** Bandeau d'état du compte entreprise (rien quand le compte est actif). */
export function companyBanner(company) {
  switch (company.company_status) {
    case "pending":
      return company.kbis_url
        ? {
            tone: "warning",
            title: "Compte en cours de vérification",
            message:
              "Notre équipe vérifie votre K-BIS. Vous pourrez publier des offres dès l'activation de votre compte.",
          }
        : {
            tone: "info",
            title: "Envoyez votre K-BIS",
            message: "Notre équipe en a besoin pour activer votre compte et vous permettre de publier des offres.",
          };
    case "rejected":
      return {
        tone: "danger",
        title: "Compte refusé",
        message: company.reject_message || "Votre compte n'a pas été validé. Contactez le support pour en savoir plus.",
      };
    case "suspended":
      return {
        tone: "muted",
        title: "Compte suspendu",
        message: "Vos offres ne sont plus visibles. Contactez le support.",
      };
    default:
      return null;
  }
}

export function formatSiret(value) {
  return formatSiretDigits(value);
}
