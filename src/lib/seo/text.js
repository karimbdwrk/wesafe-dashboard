/**
 * Garde-fous SEO sur les textes saisis par les utilisateurs (descriptions de
 * formations, centres, entreprises) et sur les contacts exposés en JSON-LD.
 * Une fiche remplie avec « Lorem ipsum » ou une frappe au hasard ne doit ni
 * servir de meta description, ni être indexée.
 */

const clean = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** Texte court pour les descriptions SEO, coupé sur un mot. */
export function excerpt(text, max = 160) {
  const c = clean(text);
  if (c.length <= max) return c;
  const cut = c.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

/**
 * Vraie description : au moins `min` caractères, pas de faux texte
 * (« lorem », « ipsum »), pas de frappe au hasard (un seul « mot » de plus de 8 caractères).
 */
export function hasRealDescription(text, min = 50) {
  const c = clean(text);
  if (c.length < min) return false;
  if (/lorem|ipsum/i.test(c)) return false;
  if (!/\s/.test(c)) return false;
  return true;
}

/** Meta description : la description si elle est vraie, sinon le texte de secours. */
export function seoDescription(text, fallback, max = 160) {
  return hasRealDescription(text) ? excerpt(text, max) : excerpt(fallback, max);
}

/** Téléphone français valide au format international (+33…), sinon undefined. */
export function schemaPhone(phone) {
  const digits = String(phone ?? "").replace(/[^\d+]/g, "");
  const national = digits.startsWith("+33")
    ? digits.slice(3)
    : digits.startsWith("0033")
      ? digits.slice(4)
      : digits.startsWith("0")
        ? digits.slice(1)
        : null;
  return national && /^[1-9]\d{8}$/.test(national) ? `+33${national}` : undefined;
}

const hostOf = (url) => {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/**
 * E-mail publiable en JSON-LD : seulement une adresse du domaine du site web
 * de l'organisation (contact@moncentre.fr pour moncentre.fr). Les adresses de
 * compte (gmail, adresses jetables…) restent hors des données structurées.
 */
export function schemaEmail(email, website) {
  const match = /^[^\s@]+@([^\s@]+\.[a-z]{2,})$/i.exec(String(email ?? "").trim());
  const host = website ? hostOf(website) : null;
  if (!match || !host) return undefined;
  const domain = match[1].toLowerCase();
  return domain === host || domain.endsWith(`.${host}`) || host.endsWith(`.${domain}`) ? email.trim() : undefined;
}
