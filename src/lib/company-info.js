/**
 * Informations d'une entreprise demandées à l'inscription et modifiables dans « Mon entreprise ».
 * Miroir de wesafe-app/app/createcompany.jsx.
 */
export const LEGAL_FORMS = [
  { label: "SASU — SAS Unipersonnelle", value: "SASU" },
  { label: "SAS — Société par Actions Simplifiée", value: "SAS" },
  { label: "EURL — SARL Unipersonnelle", value: "EURL" },
  { label: "SARL — Société à Responsabilité Limitée", value: "SARL" },
  { label: "ME — Micro-entreprise", value: "ME" },
  { label: "EI — Entreprise Individuelle", value: "EI" },
  { label: "SA — Société Anonyme", value: "SA" },
];

/** Mobile saisi « 06 12 34 56 78 » → « +33612345678 » (format de l'app), null si vide. */
export function mobileForDb(phone) {
  const d = String(phone ?? "").replace(/\D/g, "");
  if (d.startsWith("33") && d.length === 11) return `+${d}`;
  if (d.length === 10 && d.startsWith("0")) return `+33${d.slice(1)}`;
  return null;
}

/** Numéro enregistré (« +33612345678 ») → saisie nationale (« 0612345678 »). */
export function mobileFromDb(phone) {
  const d = String(phone ?? "").replace(/\D/g, "");
  if (d.startsWith("33") && d.length === 11) return `0${d.slice(2)}`;
  return d;
}

/** Vrai pour un mobile français (06 ou 07). */
export const isFrenchMobile = (phone) => /^0[67]\d{8}$/.test(String(phone ?? "").replace(/\D/g, ""));
