/**
 * Numéro français lisible, groupé par deux : « 01 23 45 67 89 ».
 * International : « +33 6 12 34 56 78 ». Seuls les chiffres (et un + en tête) sont gardés,
 * 10 chiffres au plus en national (9 après l'indicatif).
 */
export function formatPhone(value) {
  const raw = String(value ?? "");
  const intl = raw.trimStart().startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (!intl) return digits.slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");
  // +33 puis le numéro sans son 0 : 1 chiffre, puis des paires
  const code = digits.slice(0, 2);
  const rest = digits.slice(2, 11);
  if (!rest) return `+${code}`;
  return `+${code} ${rest[0]}${rest.slice(1).replace(/(\d{2})/g, " $1")}`;
}
