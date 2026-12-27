// Mise en forme automatique des champs de saisie (inscriptions).

/** Prénom / nom : lettres, espaces, tirets et apostrophes, majuscule à chaque mot (comme l'app). */
export const formatName = (val) =>
  val
    .replace(/[^a-zA-ZÀ-ÖØ-öø-ÿ \-']/g, "")
    .toLowerCase()
    .replace(/(^|[\s\-'])(\S)/g, (_, sep, char) => sep + char.toUpperCase());

/** Majuscule au début du texte (le reste est gardé tel quel : « GSF Sécurité »). */
export const capitalizeFirst = (val) => val.replace(/^(\s*)(\S)/, (_, space, char) => space + char.toUpperCase());

/** Majuscule en début de texte, de ligne et après « . », « ! », « ? » ou « … » suivis d'un espace. */
export const capitalizeSentences = (val) =>
  val.replace(/(^|[.!?…]\s+|\n\s*)([a-zà-öø-ÿ])/g, (_, before, char) => before + char.toUpperCase());

/**
 * onChange d'un champ mis en forme : applique `transform` et garde le curseur à sa place
 * (sinon React le renvoie en fin de texte dès que la valeur affichée diffère de la saisie).
 */
export function formatInput(event, transform, setValue) {
  const el = event.target;
  const typed = el.value;
  const next = transform(typed);
  setValue(next);
  if (next === typed || typeof el.setSelectionRange !== "function") return;
  const shift = next.length - typed.length;
  const start = Math.max(0, (el.selectionStart ?? typed.length) + shift);
  const end = Math.max(0, (el.selectionEnd ?? typed.length) + shift);
  requestAnimationFrame(() => {
    if (document.activeElement === el) el.setSelectionRange(start, end);
  });
}
