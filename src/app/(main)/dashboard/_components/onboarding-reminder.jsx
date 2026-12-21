"use client";

import { useCallback, useEffect, useState } from "react";

import { BellRing, CircleCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { getWithAuth, postWithAuth } from "@/lib/supabase/auth-fetch";
import { cn } from "@/lib/utils";

import { useNow } from "./live-clock";

/**
 * Dossier d'inscription d'un compte en attente (candidat, entreprise, centre) :
 * ce qui manque, relances déjà envoyées et bouton « Relancer » (notification
 * dans l'app + push + email), via /api/admin/reminders. Les relances
 * automatiques partent à J+2, J+7 et J+21 (cron en base, migration
 * 20270119090000_onboarding_reminders de l'app). Rien ne s'affiche si le compte
 * n'est pas en attente ou si la migration n'est pas appliquée.
 * Une heure minimum entre deux relances d'un même compte (vérifiée aussi en
 * base, migration 20270119090300) : le bouton est grisé en attendant.
 */

const STATE = {
  missing: { label: "À compléter", className: "bg-muted text-muted-foreground" },
  rejected: { label: "Refusé", className: "bg-destructive/10 text-destructive" },
  expired: { label: "Expiré", className: "bg-amber-500/12 text-amber-700 dark:text-amber-400" },
};

const STEP_LABEL = { 0: "Manuelle", 1: "J+2", 2: "J+7", 3: "J+21" };

const MANUAL_DELAY_MS = 60 * 60 * 1000;

const time = (ms) => new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const shortDate = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export function OnboardingReminder({ type, id, status, canSend, className }) {
  const [data, setData] = useState(null); // { available, items, log }
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = status === "pending";
  const now = useNow();

  const load = useCallback(async () => {
    const res = await getWithAuth(`/api/admin/reminders?type=${type}&id=${encodeURIComponent(id)}`);
    setData(res.ok ? await res.json() : { available: false });
  }, [type, id]);

  useEffect(() => {
    if (!pending) return;
    setData(null);
    load().catch(() => setData({ available: false }));
  }, [pending, load]);

  if (!pending || !data?.available) return null;

  const items = data.items ?? [];
  const log = data.log ?? [];
  const lastSent = log.length ? Math.max(...log.map((l) => new Date(l.sent_at).getTime())) : 0;
  const nextAllowed = lastSent + MANUAL_DELAY_MS;
  const tooSoon = lastSent > 0 && (now ? now.getTime() : Date.now()) < nextAllowed;

  async function send() {
    setBusy(true);
    const res = await postWithAuth("/api/admin/reminders", { type, id });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    setConfirm(false);
    if (!res.ok) {
      toast.error(body.error ?? "La relance n'a pas pu être envoyée.");
      return;
    }
    toast.success("Relance envoyée : notification, push et e-mail.");
    load();
  }

  return (
    <div className={cn("space-y-3", className)}>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-muted-foreground text-sm">
          <CircleCheck className="size-4 text-emerald-600" aria-hidden="true" />
          Dossier complet : en attente de vérification par l&apos;équipe.
        </p>
      ) : (
        <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
          {items.map((item) => {
            const state = STATE[item.state] ?? STATE.missing;
            return (
              <li key={item.key} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block text-foreground">{item.label}</span>
                  {item.reason && <span className="mt-0.5 block text-muted-foreground text-xs">{item.reason}</span>}
                </span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 font-medium text-[0.6875rem]", state.className)}>
                  {state.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-muted-foreground text-xs leading-relaxed">
        {log.length
          ? `Relances envoyées : ${log.map((l) => `${STEP_LABEL[l.step] ?? "—"} le ${shortDate(l.sent_at)}`).join(" · ")}.`
          : "Aucune relance envoyée."}{" "}
        Relances automatiques à J+2, J+7 et J+21 tant que le dossier est incomplet.
      </p>

      {canSend && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Button variant="outline" size="sm" onClick={() => setConfirm(true)} disabled={busy || tooSoon}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />}
            Relancer maintenant
          </Button>
          {tooSoon && (
            <span className="text-muted-foreground text-xs">
              Relance envoyée à {time(lastSent)} : prochaine possible à {time(nextAllowed)}.
            </span>
          )}
        </div>
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Envoyer une relance ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le compte reçoit une notification dans l&apos;app, un push et un e-mail avec la liste des {items.length}{" "}
              élément{items.length > 1 ? "s" : ""} à compléter (selon ses réglages de notification).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                send();
              }}
              disabled={busy}
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              Envoyer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
