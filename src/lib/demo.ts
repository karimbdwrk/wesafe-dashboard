/**
 * Bac à sable de démonstration : tous les comptes et lignes de démo ont un id
 * qui commence par ce préfixe (seeds de wesafe-app, migration 20270104090000).
 * L'isolation est faite en base (RLS) ; côté site, on refuse les paiements et
 * on signale le compte de démo.
 */
export const DEMO_ID_PREFIX = "de300000-";

export const isDemoId = (id?: string | null): boolean => !!id && id.toLowerCase().startsWith(DEMO_ID_PREFIX);

/** Adresses des comptes de démo (demo.…@wesafeapp.fr). */
export const isDemoEmail = (email?: string | null): boolean =>
  !!email && /^demo\.[^@]+@wesafeapp\.fr$/i.test(email.trim());
