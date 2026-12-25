/**
 * Documents attendus pour chaque métier d'un candidat, avec leur état.
 * Même règle que la fiche candidat de l'app (wesafe-app/utils/jobDocuments.js,
 * getJobDocumentChecklist) :
 *   • carte CNAPS, certification, permis : chacun est requis ;
 *   • diplôme : un seul de la liste suffit ;
 *   • refusé ou expiré = manquant ; SST enregistré sans date = manquant ;
 *   • permis : déclaré par le candidat, sans justificatif vérifié.
 */
import { CATEGORY } from "@/constants/categories";
import { CERTIFICATIONS } from "@/constants/certifications";
import { CNAPS_CARDS } from "@/constants/cnapscards";
import { DIPLOMAS } from "@/constants/diplomas";
import { JOB_REQUIREMENTS } from "@/constants/jobrequirements";

/** Certifications qui se renouvellent par un MAC : une date est obligatoire. */
const RENEWABLE_CERTIFICATIONS = new Set(["SST"]);

const cnapsKeyFromAcronym = (acronym) => {
  const entry = Object.entries(CNAPS_CARDS).find(([, v]) => v.acronym === acronym);
  return entry ? entry[0].toUpperCase() : acronym;
};

const docLabel = (ref, code) => {
  const item = ref[code.toLowerCase()];
  return item ? item.acronym || item.name : code;
};

const parseLicenses = (raw) =>
  (Array.isArray(raw) ? raw : String(raw || "").split(/[,;]\s*/))
    .map((l) => String(l).trim().toUpperCase())
    .filter(Boolean);

const isExpired = (d) => !!d.expires_at && new Date(d.expires_at).getTime() <= Date.now();

const isUndatedRenewal = (d) =>
  d._category === "certification" && !d.expires_at && RENEWABLE_CERTIFICATIONS.has(String(d.type).toUpperCase());

/** « ok » (vérifié), « pending » (en vérification) ou « missing ». */
const docState = (docs, category, code) => {
  const matching = docs.filter(
    (d) =>
      d._category === category &&
      String(d.type).toUpperCase() === code &&
      (d.status === "verified" || d.status === "pending") &&
      !isExpired(d) &&
      !isUndatedRenewal(d),
  );
  if (matching.some((d) => d.status === "verified")) return "ok";
  if (matching.length) return "pending";
  return "missing";
};

/** Codes exigés par les métiers, au format `${_category}:${CODE}`. */
export function requiredDocCodes(jobIds) {
  const codes = new Set();
  for (const jobId of jobIds || []) {
    const req = JOB_REQUIREMENTS[jobId];
    if (!req) continue;
    for (const a of req.cnaps) codes.add(`cnaps:${cnapsKeyFromAcronym(a)}`);
    for (const c of req.diplomas) codes.add(`diploma:${c}`);
    for (const c of req.certifications) codes.add(`certification:${c}`);
  }
  return codes;
}

/** Libellé court d'un document envoyé (hors exigences). */
export function docDisplayLabel(doc) {
  const refs = { cnaps: CNAPS_CARDS, diploma: DIPLOMAS, certification: CERTIFICATIONS };
  const ref = refs[doc._category]?.[String(doc.type).toLowerCase()];
  if (doc._category === "cnaps") return `Carte CNAPS ${ref?.acronym || doc.type}`;
  return ref?.acronym || ref?.name || doc.type;
}

/**
 * @param {string[]} jobIds  profiles.job_categories
 * @param {object[]} docs    documents avec _category (cnaps | diploma | certification), type, status, expires_at
 * @param {string|string[]} drivingLicenses  profiles.driving_licenses
 * @returns {{ id, label, name, items: { key, label, state, doc? }[] }[]}
 *   state : ok | pending | missing | declared
 *   doc : { category, types } du document à envoyer (types = codes acceptés), pour préremplir l'envoi
 */
export function getJobDocumentChecklist(jobIds, docs, drivingLicenses) {
  const licenses = parseLicenses(drivingLicenses);
  return (jobIds || []).map((jobId) => {
    const cat = CATEGORY.find((c) => c.id === jobId);
    const req = JOB_REQUIREMENTS[jobId];
    const items = [];
    if (req) {
      for (const acronym of req.cnaps) {
        const code = cnapsKeyFromAcronym(acronym);
        items.push({
          key: `cnaps:${code}`,
          label: `Carte CNAPS ${acronym}`,
          state: docState(docs, "cnaps", code),
          doc: { category: "cnaps", types: [code] },
        });
      }
      if (req.diplomas.length) {
        const states = req.diplomas.map((c) => docState(docs, "diploma", c));
        const names = req.diplomas.map((c) => docLabel(DIPLOMAS, c));
        // Diplôme validé ou en vérification : on affiche celui du candidat
        const held = states.indexOf("ok") >= 0 ? states.indexOf("ok") : states.indexOf("pending");
        items.push({
          key: "diploma",
          label:
            held >= 0
              ? `Diplôme ${names[held]}`
              : names.length === 1
                ? `Diplôme ${names[0]}`
                : `Diplôme : ${names.slice(0, -1).join(", ")} ou ${names[names.length - 1]}`,
          state: held >= 0 ? states[held] : "missing",
          doc: { category: "diploma", types: req.diplomas },
        });
      }
      for (const code of req.certifications) {
        items.push({
          key: `certification:${code}`,
          label: docLabel(CERTIFICATIONS, code),
          state: docState(docs, "certification", code),
          doc: { category: "certification", types: [code] },
        });
      }
      for (const code of req.driving_licenses) {
        items.push({
          key: `license:${code}`,
          label: `Permis ${code}`,
          state: licenses.includes(code.toUpperCase()) ? "declared" : "missing",
        });
      }
    }
    return { id: jobId, label: cat?.acronym || jobId, name: cat?.name || null, items };
  });
}

/** Certifications communes à plusieurs métiers : elles ne suffisent pas à proposer un métier. */
const GENERIC_CERTIFICATIONS = new Set(["SST"]);

/**
 * Métiers non choisis auxquels correspondent les documents du candidat (envoyés ou vérifiés),
 * comme getSuggestedJobs de l'app : métier avec carte CNAPS → toutes ses cartes ; sans carte
 * (SSIAP…) → un de ses diplômes ; et ses certifications spécifiques.
 */
export function getSuggestedJobs(jobIds, docs) {
  const selected = new Set(jobIds || []);
  const has = (category, code) => docState(docs, category, code) !== "missing";
  return Object.entries(JOB_REQUIREMENTS)
    .filter(([jobId, req]) => {
      if (selected.has(jobId)) return false;
      const certsOk = req.certifications
        .filter((c) => !GENERIC_CERTIFICATIONS.has(c))
        .every((c) => has("certification", c));
      if (!certsOk) return false;
      if (req.cnaps.length) return req.cnaps.every((a) => has("cnaps", cnapsKeyFromAcronym(a)));
      return req.diplomas.some((d) => has("diploma", d));
    })
    .map(([jobId]) => CATEGORY.find((c) => c.id === jobId))
    .filter(Boolean);
}
