"use client";

import { FileText, Lock, ShieldCheck } from "lucide-react";

import { euros } from "@/lib/billing/format";

const INTERVALS = { day: "jour", week: "semaine", month: "mois", year: "an" };

/** Montant d'une session Stripe (centimes) → « 94,80 € ». */
export const amountOf = (session, value) =>
  euros((value?.minorUnitsAmount ?? 0) / (session.minorUnitsAmountDivisor || 100));

function Row({ label, value, strong, muted }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={muted ? "text-muted-foreground" : strong ? "font-medium" : undefined}>{label}</span>
      <span className={strong ? "font-semibold text-base tabular-nums" : "tabular-nums"}>{value}</span>
    </div>
  );
}

/** Récapitulatif de la commande : lignes HT, TVA, total TTC, renouvellement d'un abonnement. */
export function OrderSummary({ session }) {
  const recurring = session.recurring;
  const per = recurring ? INTERVALS[recurring.interval] : null;
  const taxes = session.taxAmounts ?? [];

  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:p-6 lg:sticky lg:top-20">
      <h2 className="font-semibold text-[1.0625rem] tracking-[-0.01em]">Récapitulatif</h2>

      <ul className="flex flex-col gap-4">
        {session.lineItems.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-4 text-sm">
            <div className="min-w-0">
              <p className="font-medium leading-snug">{item.name}</p>
              {item.description && <p className="mt-0.5 text-muted-foreground text-xs">{item.description}</p>}
              {item.quantity > 1 && (
                <p className="mt-0.5 text-muted-foreground text-xs">
                  {item.quantity} × {amountOf(session, item.unitAmount)} HT
                </p>
              )}
            </div>
            <p className="shrink-0 tabular-nums">
              {amountOf(session, item.subtotal)} HT
              {item.recurring && <span className="text-muted-foreground"> / {INTERVALS[item.recurring.interval]}</span>}
            </p>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2 border-border/60 border-t pt-4 text-sm">
        <Row label="Sous-total HT" value={amountOf(session, session.total.subtotal)} muted />
        {taxes.length > 0 ? (
          taxes.map((t) => (
            <Row
              key={t.displayName}
              label={`${t.displayName}${t.percentage ? ` (${String(t.percentage).replace(".", ",")} %)` : ""}`}
              value={amountOf(session, t)}
              muted
            />
          ))
        ) : (
          <Row label="TVA" value={amountOf(session, session.total.taxExclusive)} muted />
        )}
        {session.total.discount?.minorUnitsAmount > 0 && (
          <Row label="Remise" value={`− ${amountOf(session, session.total.discount)}`} muted />
        )}
        <div className="mt-1 border-border/60 border-t pt-3">
          <Row label="Total TTC" value={amountOf(session, session.total.total)} strong />
        </div>
        {recurring && (
          <p className="text-muted-foreground text-xs leading-relaxed">
            Puis {amountOf(session, recurring.dueNext.total)} TTC par {per}, renouvelé automatiquement. Changement de
            formule ou résiliation à tout moment depuis votre espace.
          </p>
        )}
      </div>

      <ul className="flex flex-col gap-2.5 border-border/60 border-t pt-4 text-muted-foreground text-xs">
        <li className="flex items-center gap-2">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          Paiement chiffré et sécurisé par Stripe
        </li>
        <li className="flex items-center gap-2">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
          WeSafe ne voit jamais vos coordonnées bancaires
        </li>
        <li className="flex items-center gap-2">
          <FileText className="size-3.5 shrink-0" aria-hidden />
          Facture envoyée par e-mail et disponible dans votre espace
        </li>
      </ul>
    </aside>
  );
}
