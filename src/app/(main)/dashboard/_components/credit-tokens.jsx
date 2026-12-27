"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2 } from "lucide-react";

import { Pill, Segmented } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Jetons de crédits Last Minute d'une entreprise (un jeton = un crédit, code unique
 * « LM-XXXX-XXXX ») : disponibles dans l'ordre où ils seront utilisés (échéance la plus
 * proche d'abord), ou tous avec leur sort (utilisé pour une offre, expiré, retiré…).
 * Lecture avec la session (RLS : l'entreprise elle-même ou un admin). Migration
 * 20270206090000_credit_tokens de l'app : rien ne s'affiche avant elle (ni `heading`).
 */

const PAGE = 20;
const SOURCE = { monthly_premium: "Premium du mois", purchase: "Acheté", admin_grant: "Offert" };
const STATUS = {
  available: { label: "Disponible", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  used: { label: "Utilisé", tone: "bg-foreground/5 text-foreground" },
  expired: { label: "Expiré", tone: "bg-foreground/5 text-muted-foreground" },
  revoked: { label: "Retiré", tone: "bg-red-500/10 text-red-700 dark:text-red-400" },
  refunded: { label: "Remboursé", tone: "bg-red-500/10 text-red-700 dark:text-red-400" },
  adjusted: { label: "Ajusté", tone: "bg-foreground/5 text-muted-foreground" },
};
const dateOf = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const expired = (t) => t.status === "available" && t.expires_at && new Date(t.expires_at) <= new Date();

export function CreditTokens({ companyId, refreshKey, heading = null }) {
  const [view, setView] = useState("available");
  const [limit, setLimit] = useState(PAGE);
  const [data, setData] = useState(null); // { tokens, more, jobs } | { unavailable: true }

  const load = useCallback(async () => {
    let query = supabase
      .from("credit_tokens")
      .select("id, code, source, status, expires_at, created_at, used_at, job_id, closed_at, closed_reason")
      .eq("company_id", companyId);
    query =
      view === "available"
        ? query
            .eq("status", "available")
            .order("expires_at", { ascending: true, nullsFirst: false })
            .order("created_at", { ascending: true })
        : query.order("created_at", { ascending: false }).order("code");
    const { data: rows, error } = await query.limit(limit + 1);
    if (error) return setData({ unavailable: true });
    const tokens = (rows ?? []).slice(0, limit);
    const jobIds = [...new Set(tokens.map((t) => t.job_id).filter(Boolean))];
    const jobs = jobIds.length
      ? Object.fromEntries(
          ((await supabase.from("jobs").select("id, title").in("id", jobIds)).data ?? []).map((j) => [j.id, j.title]),
        )
      : {};
    setData({ tokens, more: (rows ?? []).length > limit, jobs });
  }, [companyId, view, limit]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey relit les jetons après un achat ou un don
  useEffect(() => {
    load().catch(() => setData({ unavailable: true }));
  }, [load, refreshKey]);

  if (data?.unavailable) return null;

  return (
    <div className="flex flex-col gap-3">
      {heading}
      <Segmented
        label="Jetons affichés"
        value={view}
        onChange={(key) => {
          setView(key);
          setLimit(PAGE);
        }}
        options={[
          { key: "available", label: "Disponibles" },
          { key: "all", label: "Tous" },
        ]}
      />
      {!data ? (
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Lecture des crédits…
        </div>
      ) : data.tokens.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {view === "available" ? "Aucun crédit disponible." : "Aucun crédit pour le moment."}
        </p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
          {data.tokens.map((t, i) => {
            const status = STATUS[expired(t) ? "expired" : t.status] ?? STATUS.available;
            return (
              <li key={t.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-mono text-sm tracking-wide">
                    {view === "available" && <span className="mr-2 text-muted-foreground tabular-nums">{i + 1}.</span>}
                    {t.code}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {SOURCE[t.source] ?? t.source} le {dateOf(t.created_at)}
                    {" · "}
                    {t.status === "used"
                      ? `utilisé le ${dateOf(t.used_at)}${data.jobs[t.job_id] ? ` pour « ${data.jobs[t.job_id]} »` : ""}`
                      : t.status !== "available" && t.closed_at
                        ? `${status.label.toLowerCase()} le ${dateOf(t.closed_at)}${t.closed_reason ? ` (${t.closed_reason})` : ""}`
                        : t.expires_at
                          ? `valable jusqu'au ${dateOf(t.expires_at)}`
                          : "sans date limite"}
                  </p>
                </div>
                <Pill className={status.tone}>{status.label}</Pill>
              </li>
            );
          })}
        </ul>
      )}
      {data?.more && (
        <Button size="sm" variant="ghost" className="w-fit" onClick={() => setLimit((l) => l + PAGE)}>
          Voir plus
        </Button>
      )}
      {view === "available" && data?.tokens.length > 1 && (
        <p className="text-muted-foreground text-xs">
          Utilisés dans cet ordre : celui qui expire le plus tôt d&apos;abord.
        </p>
      )}
    </div>
  );
}
