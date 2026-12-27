"use client";

import { useEffect, useState } from "react";

import { FileText, Loader2 } from "lucide-react";

import { Pill } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { cn } from "@/lib/utils";

/**
 * Historique des paiements d'une entreprise ou d'un centre (factures Stripe, route
 * /api/billing/payments) : date, objet, HT, TTC, statut, remboursement, facture PDF.
 * Utilisé par le compte lui-même (Facturation, Abonnement centre) et dans les fiches admin.
 * `refreshKey` : à changer pour relire (après un paiement).
 */

const PAGE = 10;
const cents = (n) => (n / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const dateOf = (unix) =>
  new Date(unix * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

const STATUS = {
  paid: { label: "Payé", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  free: { label: "Offert", tone: "bg-foreground/5 text-foreground" },
  open: { label: "À régler", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  uncollectible: { label: "Impayé", tone: "bg-red-500/10 text-red-700 dark:text-red-400" },
};

export function PaymentHistory({ account, accountId, refreshKey, compact = false }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [shown, setShown] = useState(PAGE);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey relit l'historique après un paiement
  useEffect(() => {
    if (!accountId) return;
    let alive = true;
    setError(null);
    postWithAuth("/api/billing/payments", { account, accountId })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) setError(data.error ?? "Historique des paiements indisponible.");
        else setRows(data.payments ?? []);
      })
      .catch(() => alive && setError("Historique des paiements indisponible."));
    return () => {
      alive = false;
    };
  }, [account, accountId, refreshKey]);

  if (error) return <p className="text-muted-foreground text-sm">{error}</p>;
  if (!rows) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Lecture des paiements…
      </div>
    );
  }
  if (rows.length === 0) return <p className="text-muted-foreground text-sm">Aucun paiement pour le moment.</p>;

  const total = rows.reduce((s, r) => s + (r.status === "paid" ? r.ttc - r.refunded : 0), 0);

  return (
    <div className="flex flex-col gap-3">
      <ul className={cn("divide-y divide-border/60 rounded-xl border border-border/60", !compact && "bg-card")}>
        {rows.slice(0, shown).map((r) => {
          const status = STATUS[r.status] ?? STATUS.paid;
          return (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm">{r.description}</p>
                <p className="mt-0.5 text-muted-foreground text-xs">
                  {dateOf(r.date)}
                  {r.number && ` · Facture ${r.number}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="font-medium text-sm tabular-nums">{cents(r.ttc)} TTC</p>
                  <p className="text-muted-foreground text-xs tabular-nums">{cents(r.ht)} HT</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Pill className={status.tone}>{status.label}</Pill>
                  {r.refunded > 0 && (
                    <Pill className="bg-red-500/10 text-red-700 dark:text-red-400">
                      {r.refunded >= r.ttc ? "Remboursé" : `Remboursé ${cents(r.refunded)}`}
                    </Pill>
                  )}
                </div>
                {(r.pdf || r.url) && (
                  <Button
                    asChild
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0"
                    aria-label={`Facture ${r.number ?? ""} (PDF)`}
                  >
                    <a href={r.pdf ?? r.url} target="_blank" rel="noopener noreferrer">
                      <FileText className="size-4" aria-hidden="true" />
                    </a>
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-muted-foreground text-xs">
          {rows.length} paiement{rows.length > 1 ? "s" : ""} · total réglé {cents(total)} TTC
          {rows.some((r) => r.refunded > 0) && ", remboursements déduits"}
        </p>
        {rows.length > shown && (
          <Button size="sm" variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
            Voir plus
          </Button>
        )}
      </div>
    </div>
  );
}
