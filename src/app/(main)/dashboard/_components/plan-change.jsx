"use client";

import { useCallback, useEffect, useState } from "react";

import { loadStripe } from "@stripe/stripe-js";
import { CalendarClock, CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PUBLISHABLE_KEY } from "@/lib/billing/start-checkout";
import { postWithAuth } from "@/lib/supabase/auth-fetch";

/**
 * Changement d'offre d'un abonnement en cours, sans passer par le portail Stripe
 * (route /api/stripe/change-plan) : montée immédiate au prorata payée sur la carte
 * enregistrée, baisse ou passage annuel → mensuel à l'échéance.
 */

const ROUTE = "/api/stripe/change-plan";
const cents = (n) => (n / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const dateOf = (unix) =>
  new Date(unix * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const cycleLabel = (cycle) => (cycle === "yearly" ? "annuel" : "mensuel");
const perPeriod = (cycle) => (cycle === "yearly" ? "an" : "mois");
const BRANDS = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", cartes_bancaires: "CB" };

let stripePromise;
const getStripe = () => {
  stripePromise ??= PUBLISHABLE_KEY ? loadStripe(PUBLISHABLE_KEY, { locale: "fr" }) : Promise.resolve(null);
  return stripePromise;
};

async function call(body) {
  const res = await postWithAuth(ROUTE, body);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error ?? "Une erreur est survenue, réessayez.");
    err.portal = Boolean(data.portal);
    throw err;
  }
  return data;
}

/** Abonnement Stripe en cours (offre, cycle, échéance, changement programmé). */
export function usePlanStatus(account, accountId, enabled = true) {
  const [status, setStatus] = useState(null);
  const reload = useCallback(async () => {
    if (!accountId || !enabled) return setStatus(null);
    try {
      const data = await call({ account, accountId, action: "status" });
      setStatus(data.subscription ?? null);
    } catch {
      setStatus(null);
    }
  }, [account, accountId, enabled]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { status, reload };
}

/** « Passage à Plus (mensuel) le 27 janvier 2027 · Annuler ». */
export function ScheduledChange({ account, accountId, scheduled, labelOf, onCancelled }) {
  const [busy, setBusy] = useState(false);
  if (!scheduled) return null;
  async function cancel() {
    setBusy(true);
    try {
      await call({ account, accountId, action: "cancel_scheduled" });
      toast.success("Changement annulé : votre offre actuelle continue.");
      await onCancelled?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-muted/60 px-3 py-2 text-sm">
      <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span>
        Passage à <span className="font-medium">{labelOf(scheduled.plan)}</span> ({cycleLabel(scheduled.cycle)}) le{" "}
        {dateOf(scheduled.date)}
      </span>
      <button
        type="button"
        onClick={cancel}
        disabled={busy}
        className="font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50"
      >
        {busy ? "Annulation…" : "Annuler"}
      </button>
    </div>
  );
}

function Row({ label, children, hint }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="text-sm">{label}</p>
        {hint && <p className="mt-0.5 text-muted-foreground text-xs">{hint}</p>}
      </div>
      <div className="text-right font-medium text-sm tabular-nums">{children}</div>
    </div>
  );
}

/**
 * Fenêtre de confirmation : montant dû aujourd'hui, prochain prélèvement, carte.
 * `target` = { plan, cycle } ; `onDone({ mode, plan })` une fois appliqué ou programmé.
 */
export function PlanChangeDialog({ account, accountId, target, labelOf, onOpenChange, onDone, onPortal }) {
  const open = Boolean(target);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) return;
    let alive = true;
    setPreview(null);
    setError(null);
    call({ account, accountId, action: "preview", planKey: target.plan, cycle: target.cycle })
      .then((data) => alive && setPreview(data))
      .catch((err) => alive && setError(err));
    return () => {
      alive = false;
    };
  }, [account, accountId, target]);

  const close = () => !submitting && onOpenChange(false);

  async function confirm() {
    setSubmitting(true);
    setError(null);
    try {
      let result = await call({
        account,
        accountId,
        action: "confirm",
        planKey: target.plan,
        cycle: target.cycle,
        prorationDate: preview?.prorationDate,
      });
      if (result.state === "action") {
        // Authentification demandée par la banque (3-D Secure), dans la page
        const stripe = await getStripe();
        if (stripe) await stripe.handleNextAction({ clientSecret: result.clientSecret });
        result = await call({ account, accountId, action: "settle", invoiceId: result.invoiceId });
      }
      onDone({
        mode: result.state === "scheduled" ? "later" : result.state === "processing" ? "processing" : "now",
        plan: target.plan,
        date: result.date,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const later = preview?.mode === "later";
  // Offre affichée : la dernière demandée, gardée pendant la fermeture de la fenêtre
  // (`target` repasse à null dès la confirmation, le contenu reste affiché le temps de l'animation)
  const shown = target ?? preview?.target ?? null;
  const label = shown ? `${labelOf(shown.plan)} (${cycleLabel(shown.cycle)})` : "";
  const card = preview?.card;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Passer à {label}</DialogTitle>
          <DialogDescription>
            {preview?.current && (
              <>
                Offre actuelle : {labelOf(preview.current.plan)} ({cycleLabel(preview.current.cycle)}).{" "}
              </>
            )}
            {later
              ? "Le changement prendra effet à la fin de la période déjà payée."
              : preview
                ? "Le changement est immédiat."
                : null}
          </DialogDescription>
        </DialogHeader>

        {!preview && !error && (
          <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Calcul du montant…
          </div>
        )}

        {preview && (
          <div className="divide-y divide-border/60 rounded-xl border border-border/60 px-4">
            {later ? (
              <Row
                label="À payer aujourd'hui"
                hint={`Votre offre actuelle reste active jusqu'au ${dateOf(preview.renewalDate)}.`}
              >
                {cents(0)}
              </Row>
            ) : (
              <Row label="À payer aujourd'hui" hint="Prorata de la période en cours, offre actuelle déduite. TTC.">
                {cents(preview.dueNow)}
              </Row>
            )}
            <Row
              label={
                later
                  ? `À partir du ${dateOf(preview.renewalDate)}`
                  : `Puis, à partir du ${dateOf(preview.renewalDate)}`
              }
            >
              {cents(preview.renewalAmount)} TTC / {perPeriod(preview.target?.cycle)}
            </Row>
            {!later && (
              <Row label="Carte utilisée">
                {card ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CreditCard className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {BRANDS[card.brand] ?? card.brand}
                    {card.last4 && ` •••• ${card.last4}`}
                  </span>
                ) : (
                  <span className="text-muted-foreground">Aucune</span>
                )}
              </Row>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive text-sm">
            {error.message}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          {error?.portal && onPortal ? (
            <Button variant="outline" className="rounded-full" onClick={onPortal}>
              Gérer mon abonnement
            </Button>
          ) : (
            <Button variant="outline" className="rounded-full" onClick={close} disabled={submitting}>
              Annuler
            </Button>
          )}
          <Button
            className="rounded-full"
            onClick={confirm}
            disabled={!preview || submitting || (!later && !card && preview.dueNow > 0)}
          >
            {submitting && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
            {later
              ? "Programmer le changement"
              : preview?.dueNow > 0
                ? `Confirmer et payer ${cents(preview.dueNow)}`
                : "Confirmer le changement"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
