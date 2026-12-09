"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2, Mail, Send, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  currentUserId,
  fetchCategories,
  personName,
  toastError,
  toneClass,
  verifiedCategoryCodes,
} from "@/lib/training/catalog";
import { formatDate } from "@/lib/training/training";

import { CenterPageSkeleton } from "../_components/center-ui";
import { useConfirm } from "../_components/confirm-dialog";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Formateurs rattachés au centre et invitations. */
export default function CenterTrainersPage() {
  const [confirm, confirmDialog] = useConfirm();
  const [data, setData] = useState(null);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const userId = await currentUserId();
    const [links, invitations, usage, cats] = await Promise.all([
      supabase
        .from("center_trainers")
        .select(
          "trainer_id, started_at, source, trainers(id, profiles(firstname, lastname), trainer_category_status(category_code, status, expires_at))",
        )
        .eq("center_id", userId)
        .eq("status", "active")
        .order("started_at", { ascending: false }),
      supabase
        .from("trainer_invitations")
        .select("id, email, created_at, expires_at")
        .eq("center_id", userId)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false }),
      supabase.rpc("center_subscription_usage"),
      fetchCategories().catch(() => []),
    ]);
    if (links.error || invitations.error) toast.error("Impossible de charger vos formateurs.");
    setData({
      centerId: userId,
      links: links.data ?? [],
      invitations: invitations.data ?? [],
      usage: Array.isArray(usage.data) ? usage.data[0] : usage.data,
      labels: Object.fromEntries(cats.map((c) => [c.code, c.label])),
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <CenterPageSkeleton />;

  const normalizedEmail = email.trim().toLowerCase();
  const { usage } = data;
  const atLimit = usage?.max_trainers != null && usage.active_trainers >= usage.max_trainers;

  async function sendInvitation(e) {
    e.preventDefault();
    if (!EMAIL_RE.test(normalizedEmail)) return toast.error("Adresse email invalide.");
    setSending(true);
    const { error } = await supabase
      .from("trainer_invitations")
      .insert({ center_id: data.centerId, email: normalizedEmail, message: message.trim() || null });
    setSending(false);
    if (error) {
      return toastError(
        error,
        error.code === "23505"
          ? "Une invitation est déjà en attente pour cette adresse."
          : "L'invitation n'a pas pu être envoyée.",
      );
    }
    setEmail("");
    setMessage("");
    toast.success("Invitation envoyée", { description: "Le formateur la retrouvera dans son Espace formateur." });
    load();
  }

  async function revoke(inv) {
    const ok = await confirm({
      title: "Annuler l'invitation ?",
      description: `${inv.email} ne pourra plus l'accepter.`,
      cancelLabel: "Garder",
      confirmLabel: "Annuler l'invitation",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("trainer_invitations").update({ status: "revoked" }).eq("id", inv.id);
    if (error) return toastError(error, "Impossible d'annuler l'invitation.");
    load();
  }

  async function end(link) {
    const name = personName(link.trainers?.profiles);
    const ok = await confirm({
      title: `Retirer ${name} de votre centre ?`,
      description: "Il ne pourra plus être assigné à vos formations. Vous pourrez l'inviter à nouveau.",
      confirmLabel: "Retirer",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase
      .from("center_trainers")
      .update({ status: "ended" })
      .eq("center_id", data.centerId)
      .eq("trainer_id", link.trainer_id);
    if (error) return toastError(error, "Impossible de retirer ce formateur.");
    toast.success(`${name} ne fait plus partie de vos formateurs.`);
    load();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-bold text-2xl tracking-tight">Formateurs</h1>
        <p className="text-muted-foreground text-sm">
          Seuls les formateurs rattachés peuvent être assignés à vos formations. Chacun fait vérifier ses documents par
          spécialité.
          {usage?.max_trainers != null &&
            ` ${usage.active_trainers}/${usage.max_trainers} formateurs avec votre offre.`}
        </p>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Formateurs rattachés ({data.links.length})</h2>
        {data.links.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <Users className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-muted-foreground text-sm">Invitez vos formateurs avec le formulaire ci-dessous.</p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y">
            {data.links.map((link) => {
              const name = personName(link.trainers?.profiles);
              const verified = verifiedCategoryCodes(link.trainers?.trainer_category_status);
              return (
                <li key={link.trainer_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-sm">{name}</p>
                    <p className="text-muted-foreground text-xs">
                      Rattaché le {formatDate(link.started_at)}
                      {link.source === "recruitment" ? " · recruté via une offre" : ""}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {verified.length ? (
                        verified.map((code) => (
                          <span key={code} className={`rounded-md px-2 py-0.5 text-xs ${toneClass("success")}`}>
                            {data.labels[code] ?? code}
                          </span>
                        ))
                      ) : (
                        <span className={`rounded-md px-2 py-0.5 text-xs ${toneClass("warning")}`}>
                          Aucune spécialité vérifiée
                        </span>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => end(link)}>
                    <UserMinus className="mr-1.5 size-3.5" aria-hidden="true" />
                    Retirer
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <div>
          <h2 className="font-semibold">Inviter un formateur</h2>
          <p className="text-muted-foreground text-sm">
            Il reçoit un email et retrouve l&apos;invitation dans son Espace formateur de l&apos;app WeSafe.
          </p>
        </div>
        <form onSubmit={sendInvitation} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-email">Email du formateur</Label>
            <Input
              id="invite-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@exemple.fr"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-message">Message (facultatif)</Label>
            <Textarea id="invite-message" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          {atLimit && (
            <p className="text-amber-700 text-sm dark:text-amber-400">
              Vous avez atteint le nombre de formateurs de votre offre : passez à une offre supérieure pour en inviter.
            </p>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={sending || !normalizedEmail}>
              {sending ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="mr-1.5 size-4" aria-hidden="true" />
              )}
              Envoyer l&apos;invitation
            </Button>
          </div>
        </form>

        {data.invitations.length > 0 && (
          <div className="flex flex-col gap-2 border-t pt-4">
            <h3 className="font-medium text-sm">Invitations en attente</h3>
            <ul className="flex flex-col divide-y">
              {data.invitations.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <Mail className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{inv.email}</span>
                    <span className="shrink-0 text-muted-foreground text-xs">
                      expire le {formatDate(inv.expires_at)}
                    </span>
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => revoke(inv)}>
                    Annuler
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      {confirmDialog}
    </div>
  );
}
