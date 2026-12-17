/** Salutation des accueils : « Bonjour » de 5 h à 18 h, « Bonsoir » le reste du temps. */
export function greeting(date = new Date()) {
  const h = date.getHours();
  return h >= 5 && h < 18 ? "Bonjour" : "Bonsoir";
}
