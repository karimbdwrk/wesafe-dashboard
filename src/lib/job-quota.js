import { supabase } from "@/lib/supabase/supabaseClient";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Quota d'offres de l'entreprise connectée, calculé en base (RPC company_job_quota,
 * migration 20270204090000_plan_limits de l'app) : publications des 30 derniers
 * jours, un brouillon ne compte pas, archiver ou supprimer ne rend pas de place.
 * La base refuse aussi la publication au-delà (P0001 « Limite de votre abonnement : … »).
 *
 * @returns {Promise<{ limit: number, used: number, reached: boolean, nextFreeAt: Date | null, daysUntilSlot: number | null }>}
 *   limit = Infinity pour une formule illimitée.
 */
export async function fetchJobQuota() {
  const { data, error } = await supabase.rpc("company_job_quota");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return jobQuotaFrom(row);
}

/** Mise en forme d'une ligne de company_job_quota (exportée pour les tests). */
export function jobQuotaFrom(row, now = Date.now()) {
  const limit = row?.max_jobs ?? Infinity;
  const used = row?.used ?? 0;
  const reached = limit !== Infinity && used >= limit;
  const nextFreeAt = row?.next_free_at ? new Date(row.next_free_at) : null;
  const daysUntilSlot =
    reached && nextFreeAt ? Math.max(1, Math.ceil((nextFreeAt.getTime() - now) / DAY)) : reached ? 1 : null;
  return { limit, used, reached, nextFreeAt, daysUntilSlot };
}

/** Quota en attente de chargement : rien n'est bloqué. */
export const EMPTY_JOB_QUOTA = { limit: Infinity, used: 0, reached: false, nextFreeAt: null, daysUntilSlot: null };
