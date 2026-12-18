"use client";

import { useEffect, useState } from "react";

import { Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  FUNDING_PAYMENT_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  paymentMethodCaption,
  paymentMethodLabel,
  toastError,
} from "@/lib/training/catalog";
import { cn } from "@/lib/utils";

/*
 * Suivi du règlement d'une inscription à une formation (déclaratif : aucun paiement
 * ne passe par le site). Miroir de wesafe-app/components/BookingPayment.jsx.
 * Règles en base (migration 20270112090000 de l'app) : seul le centre modifie, sur une
 * inscription en attente ou confirmée ; chaque changement est historisé et notifie
 * le candidat (notification + email).
 */

const NOTE_MAX = 500;

/** Point de la frise selon le ton du statut. */
const DOT = {
  success: "bg-green-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  info: "bg-blue-500",
  muted: "bg-zinc-400",
};

const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

export function PaymentPill({ status, className }) {
  const s = PAYMENT_STATUS[status] ?? PAYMENT_STATUS.unpaid;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium text-xs",
        s.className,
        className,
      )}
    >
      <Wallet className="size-3" aria-hidden="true" />
      {s.label}
    </span>
  );
}

/** Statut, moyen / financeur et note du centre. */
export function PaymentSummary({ booking, candidate = false }) {
  const method = paymentMethodLabel(booking?.payment_method, { candidate });
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <PaymentPill status={booking?.payment_status} />
        {method && (
          <span className="text-muted-foreground text-xs">
            {paymentMethodCaption(booking.payment_status)} : {method}
          </span>
        )}
      </div>
      {booking?.payment_note && (
        <p className="text-sm">
          <span className="text-muted-foreground">{candidate ? "Note du centre : " : "Note : "}</span>
          {booking.payment_note}
        </p>
      )}
    </div>
  );
}

/** Historique des changements de règlement, du plus récent au plus ancien. */
export function PaymentHistory({ bookingId, candidate = false, refreshKey }) {
  const [events, setEvents] = useState(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey recharge après un enregistrement
  useEffect(() => {
    if (!bookingId) return;
    let active = true;
    setEvents(null);
    supabase
      .from("training_booking_payment_events")
      .select("id, payment_status, payment_method, note, created_at")
      .eq("booking_id", bookingId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.warn("[règlement] historique :", error.message);
        setEvents(data ?? []);
      });
    return () => {
      active = false;
    };
  }, [bookingId, refreshKey]);

  if (!events) return <p className="text-muted-foreground text-sm">Chargement…</p>;
  if (!events.length)
    return <p className="text-muted-foreground text-sm">Aucun changement enregistré pour l'instant.</p>;

  return (
    <ol className="flex flex-col">
      {events.map((e, i) => {
        const s = PAYMENT_STATUS[e.payment_status] ?? PAYMENT_STATUS.unpaid;
        const method = paymentMethodLabel(e.payment_method, { candidate });
        const last = i === events.length - 1;
        return (
          <li key={e.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", DOT[s.tone] ?? DOT.muted)} />
              {!last && <span className="my-1 w-px flex-1 bg-border" />}
            </div>
            <div className={cn("min-w-0 flex-1", !last && "pb-4")}>
              <p className="font-medium text-sm">
                {s.label}
                {method && <span className="font-normal text-muted-foreground"> · {method}</span>}
              </p>
              {e.note && <p className="text-sm">{e.note}</p>}
              <p className="text-muted-foreground text-xs tabular-nums">{formatDateTime(e.created_at)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function RadioList({ name, value, onChange, options }) {
  return (
    <RadioGroup value={value ?? ""} onValueChange={onChange} className="gap-0 overflow-hidden rounded-xl border">
      {options.map((o) => {
        const id = `${name}-${o.value}`;
        return (
          <Label
            key={o.value}
            htmlFor={id}
            className="flex cursor-pointer items-center gap-3 border-t px-3.5 py-3 font-normal text-sm first:border-t-0 hover:bg-muted/50 has-[[data-state=checked]]:bg-primary/5"
          >
            <RadioGroupItem id={id} value={o.value} />
            {o.label}
          </Label>
        );
      })}
    </RadioGroup>
  );
}

/**
 * Feuille du centre pour modifier le règlement d'une inscription.
 * `booking` : { id, payment_status, payment_method, payment_note }.
 */
export function BookingPaymentSheet({ booking, candidateName, subtitle, open, onOpenChange, onSaved }) {
  const [status, setStatus] = useState("unpaid");
  const [method, setMethod] = useState(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [showError, setShowError] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);

  // Valeurs actuelles à chaque ouverture
  useEffect(() => {
    if (!open || !booking) return;
    setStatus(booking.payment_status ?? "unpaid");
    setMethod(booking.payment_method ?? null);
    setNote(booking.payment_note ?? "");
    setShowError(false);
  }, [open, booking]);

  const needsMethod = status !== "unpaid";
  const unchanged =
    !!booking &&
    status === (booking.payment_status ?? "unpaid") &&
    (needsMethod ? method : null) === (booking.payment_method ?? null) &&
    note.trim() === (booking.payment_note ?? "");

  async function save(e) {
    e.preventDefault();
    if (!booking) return;
    if (needsMethod && !method) {
      setShowError(true);
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("training_bookings")
      .update({
        payment_status: status,
        payment_method: needsMethod ? method : null,
        payment_note: note.trim() || null,
      })
      .eq("id", booking.id);
    setSaving(false);
    if (error) return toastError(error, "La mise à jour du règlement a échoué.");
    toast.success("Règlement mis à jour, le candidat est prévenu.");
    setHistoryKey((k) => k + 1);
    onSaved?.();
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="shrink-0 border-border/60 border-b px-6 pt-5 pb-4">
          <SheetTitle className="font-semibold text-[1.0625rem] tracking-[-0.01em]">Règlement</SheetTitle>
          <SheetDescription className="truncate text-sm">
            {[candidateName, subtitle].filter(Boolean).join(" · ")}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-medium text-sm">Statut</legend>
              <RadioList
                name="payment-status"
                value={status}
                onChange={setStatus}
                options={Object.entries(PAYMENT_STATUS).map(([value, s]) => ({ value, label: s.label }))}
              />
              <p className="text-muted-foreground text-xs">
                Le candidat reçoit une notification et un email à chaque modification.
              </p>
            </fieldset>

            {needsMethod && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 font-medium text-sm">
                  {FUNDING_PAYMENT_STATUSES.includes(status) ? "Financeur" : "Réglé par"}
                </legend>
                <RadioList
                  name="payment-method"
                  value={method}
                  onChange={(v) => {
                    setMethod(v);
                    setShowError(false);
                  }}
                  options={PAYMENT_METHODS.map((m) => ({ value: m.code, label: m.label }))}
                />
                {showError && !method && (
                  <p className="text-destructive text-xs" role="alert">
                    Choisissez qui règle ou finance la formation.
                  </p>
                )}
              </fieldset>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="payment-note">Note pour le candidat</Label>
              <Textarea
                id="payment-note"
                value={note}
                maxLength={NOTE_MAX}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex. : dossier OPCO n° 2026-1234"
                rows={3}
              />
              <p className="text-muted-foreground text-xs">
                Facultatif · visible du candidat (n° de dossier, échéance, montant restant…). {note.length}/{NOTE_MAX}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="font-medium text-sm">Historique</h3>
              {booking && <PaymentHistory bookingId={booking.id} refreshKey={historyKey} />}
            </div>
          </div>

          <div className="shrink-0 border-border/60 border-t px-6 py-4">
            <Button type="submit" className="w-full rounded-full" disabled={saving || unchanged}>
              {saving ? "Enregistrement…" : "Enregistrer et prévenir le candidat"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
