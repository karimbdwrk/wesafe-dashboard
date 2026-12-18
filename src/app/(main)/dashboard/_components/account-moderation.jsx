"use client";

import { useEffect, useState } from "react";

import { Ban, Loader2, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getWithAuth, postWithAuth } from "@/lib/supabase/auth-fetch";
import { cn } from "@/lib/utils";

/**
 * Accès au compte (super admin) : bloquer / débloquer, supprimer / restaurer un
 * candidat, une entreprise ou un centre, via /api/admin/accounts. L'état réel
 * (connexion bannie ou non) est lu côté serveur ; rien ne s'affiche pour un
 * administrateur simple (la route répond 403) ni pour un compte d'administration.
 */

const longDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;

export function AccountModeration({
  type,
  id,
  status,
  deletionDate,
  onChange,
  onBlockedChange,
  title,
  hint,
  className,
  as: Wrapper = "section",
}) {
  const [state, setState] = useState(null); // { banned, reason, at } | "hidden"
  const [dialog, setDialog] = useState(null); // "block" | "delete" | null
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let active = true;
    setState(null);
    getWithAuth(`/api/admin/accounts?id=${encodeURIComponent(id)}`)
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) return setState("hidden");
        const data = await res.json();
        setState(data.isAdmin || !data.exists ? "hidden" : data);
      })
      .catch(() => active && setState("hidden"));
    return () => {
      active = false;
    };
  }, [id]);

  // Le parent peut adapter ses actions (ex. statut d'un centre bloqué)
  const bannedNow = state && state !== "hidden" ? !!state.banned : false;
  useEffect(() => {
    onBlockedChange?.(bannedNow);
  }, [bannedNow, onBlockedChange]);

  if (state === "hidden") return null;

  const deleted = status === "deleted";
  const blocked = !deleted && !!state?.banned;

  async function run(action) {
    setBusy(action);
    const res = await postWithAuth("/api/admin/accounts", { action, type, id, reason: reason.trim() || undefined });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      toast.error(data.error || "L'action n'a pas abouti.");
      return;
    }
    const banned = action === "block" || action === "delete";
    setState({ banned, reason: banned ? reason.trim() || null : null, at: banned ? new Date().toISOString() : null });
    setDialog(null);
    setReason("");
    onChange?.({ status: data.status, deletion_date: data.deletion_date });
    toast.success(
      {
        block: "Compte bloqué : plus aucune connexion possible.",
        unblock: "Compte débloqué.",
        delete: "Compte supprimé. Il reste restaurable pendant 30 jours.",
        restore: "Compte restauré.",
      }[action],
    );
  }

  return (
    <Wrapper className={cn("flex flex-col gap-3", className)}>
      {(title || hint) && (
        <div className="flex flex-col gap-0.5">
          {title && <h3 className="font-semibold text-sm">{title}</h3>}
          {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
        </div>
      )}
      {state === null ? (
        <div className="flex h-[4.5rem] items-center justify-center rounded-2xl border border-border/60 bg-card">
          <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center",
            deleted
              ? "border-border/60 bg-muted/50"
              : blocked
                ? "border-red-500/25 bg-red-500/[0.06]"
                : "border-border/60 bg-card",
          )}
        >
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full",
              deleted
                ? "bg-muted text-muted-foreground"
                : blocked
                  ? "bg-red-500/12 text-red-600 dark:text-red-400"
                  : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
            )}
            aria-hidden="true"
          >
            {deleted ? (
              <Trash2 className="size-4" />
            ) : blocked ? (
              <Ban className="size-4" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">
              {deleted ? "Compte supprimé" : blocked ? "Connexion bloquée" : "Accès autorisé"}
            </p>
            <p className="text-muted-foreground">
              {deleted
                ? `Données effacées définitivement${deletionDate ? ` le ${longDate(deletionDate)}` : " sous 30 jours"}. Restaurable d'ici là.`
                : blocked
                  ? [state.at && `Depuis le ${longDate(state.at)}`, state.reason && `Motif : ${state.reason}`]
                      .filter(Boolean)
                      .join(" · ") || "Plus aucune connexion possible."
                  : "Peut se connecter à l'app et au site."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {deleted ? (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={!!busy}
                onClick={() => run("restore")}
              >
                {busy === "restore" ? (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
                )}
                Restaurer
              </Button>
            ) : (
              <>
                {blocked ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={!!busy}
                    onClick={() => run("unblock")}
                  >
                    {busy === "unblock" && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                    Débloquer
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={!!busy}
                    onClick={() => setDialog("block")}
                  >
                    Bloquer l'accès
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={!!busy}
                  onClick={() => setDialog("delete")}
                >
                  Supprimer
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <AlertDialog
        open={!!dialog}
        onOpenChange={(open) => {
          if (busy) return;
          if (!open) {
            setDialog(null);
            setReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dialog === "delete" ? "Supprimer ce compte ?" : "Bloquer l'accès à ce compte ?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === "delete"
                ? `Le compte est désactivé tout de suite, comme une suppression demandée depuis l'app : plus aucune connexion possible. Les données sont effacées après 30 jours ; d'ici là, vous pouvez le restaurer.${type === "company" ? " Un abonnement Stripe en cours n'est pas résilié automatiquement." : ""}`
                : "Plus aucune connexion possible, ni dans l'app ni sur le site, jusqu'au déblocage (une session déjà ouverte expire dans l'heure). Les données du compte sont conservées."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="moderation-reason">Motif (interne, facultatif)</Label>
            <Textarea
              id="moderation-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ex. : fraude aux documents, comportement abusif…"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!busy}>Annuler</AlertDialogCancel>
            <Button variant="destructive" disabled={!!busy} onClick={() => run(dialog)}>
              {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
              {dialog === "delete" ? "Supprimer le compte" : "Bloquer l'accès"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Wrapper>
  );
}
