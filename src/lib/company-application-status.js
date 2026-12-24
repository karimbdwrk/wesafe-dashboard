/**
 * Statuts d'une candidature vus de l'entreprise : libellés courts et couleurs
 * des pastilles (mêmes que la page Candidatures), pour l'accueil et la messagerie.
 */
export const COMPANY_APPLICATION_STATUS = Object.fromEntries(
  Object.entries({
    applied: ["À examiner", "bg-sky-500/10 text-sky-700 dark:text-sky-300"],
    selected: ["Sélectionné", "bg-primary/10 text-primary"],
    contract_sent: ["Contrat envoyé", "bg-amber-500/10 text-amber-700 dark:text-amber-300"],
    contract_signed_candidate: ["Signé par le candidat", "bg-amber-500/10 text-amber-700 dark:text-amber-300"],
    contract_signed_pro: ["Contrat finalisé", "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"],
    confirmed: ["Mission confirmée", "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"],
    rejected: ["Refusée", "bg-red-500/10 text-red-700 dark:text-red-300"],
  }).map(([k, [label, className]]) => [k, { label, className }]),
);

/** Mission acquise : contrat signé des deux côtés ou mission confirmée sans contrat. */
export const isMissionDone = (status) => status === "contract_signed_pro" || status === "confirmed";
