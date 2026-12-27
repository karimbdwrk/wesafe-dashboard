/**
 * Retour vers l'app mobile après un passage sur le site (achat d'abonnement,
 * de crédits…). L'écran de l'app à rouvrir est gardé dans le sessionStorage de
 * l'onglet : il survit à l'aller-retour Stripe.
 */

const STORAGE_KEY = "wesafe_app_return";
const APP_SCHEME = "wesafe-app://";

/**
 * Route expo-router de l'app (ex. "subscription", "job?id=<uuid>"), "" = accueil
 * de l'app. Un seul paramètre `id` (UUID) est accepté.
 */
export function sanitizeAppRoute(route: string | null | undefined): string {
  if (!route) return "";
  return /^[a-z0-9/_-]{1,64}(\?id=[0-9a-f-]{36})?$/i.test(route) ? route.replace(/^\/+/, "") : "";
}

export function rememberAppReturn(route: string | null | undefined) {
  try {
    sessionStorage.setItem(STORAGE_KEY, sanitizeAppRoute(route));
  } catch {
    // Navigation privée : pas de bouton retour, sans gravité
  }
}

/** null si l'utilisateur n'arrive pas de l'app. */
export function getAppReturn(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearAppReturn() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignoré
  }
}

export function appDeepLink(route: string): string {
  return `${APP_SCHEME}${sanitizeAppRoute(route)}`;
}

/**
 * Fin d'un paiement ouvert depuis l'app (page /paiement-app) : ce lien ferme la
 * feuille de paiement de l'app (utils/openCheckout.js de l'app), qui se met à jour.
 * `status` : ok | programme | annule.
 */
export function paymentReturnLink(status: string, purchase?: string | null): string {
  const params = new URLSearchParams({ statut: status });
  if (purchase && /^[a-z-]{1,32}$/.test(purchase)) params.set("achat", purchase);
  return `${APP_SCHEME}paiement?${params.toString()}`;
}
