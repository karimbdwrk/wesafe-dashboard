"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2, Mail, Send, UserMinus, Users, X } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  InitialsAvatar,
  ListGroup,
  Meter,
  PageHeader,
  PageSkeleton,
  Pill,
  SectionTitle,
  Surface,
} from "@/app/(main)/dashboard/_components/space-ui";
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

  if (!data) return <PageSkeleton />;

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
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Formateurs"
        description="Seuls les formateurs rattachés peuvent être assignés à vos formations. Chacun fait vérifier ses documents par spécialité."
        actions={
          usage?.max_trainers != null && (
            <div className="flex w-48 flex-col gap-1.5">
              <span className="text-muted-foreground text-xs tabular-nums">
                {usage.active_trainers} sur {usage.max_trainers} formateurs
              </span>
              <Meter value={usage.active_trainers} max={usage.max_trainers} label="Formateurs utilisés" />
            </div>
          )
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="flex flex-col gap-3">
          <SectionTitle>Rattachés · {data.links.length}</SectionTitle>
          {data.links.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Aucun formateur pour l'instant"
              description="Invitez vos formateurs : ils acceptent depuis leur Espace formateur de l'app WeSafe."
            />
          ) : (
            <ListGroup>
              {data.links.map((link) => {
                const name = personName(link.trainers?.profiles);
                const verified = verifiedCategoryCodes(link.trainers?.trainer_category_status);
                return (
                  <li key={link.trainer_id} className="flex items-start gap-3.5 px-4 py-3.5">
                    <InitialsAvatar name={name} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[0.9375rem] tracking-[-0.005em]">{name}</p>
                      <p className="text-muted-foreground text-sm">
                        Depuis le {formatDate(link.started_at)}
                        {link.source === "recruitment" ? " · recruté via une offre" : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {verified.length ? (
                          verified.map((code) => (
                            <Pill key={code} className={toneClass("success")}>
                              {data.labels[code] ?? code}
                            </Pill>
                          ))
                        ) : (
                          <Pill className={toneClass("warning")}>Aucune spécialité vérifiée</Pill>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 rounded-full text-muted-foreground"
                      aria-label={`Retirer ${name}`}
                      onClick={() => end(link)}
                    >
                      <UserMinus className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ListGroup>
          )}
        </section>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-6">
          <Surface
            title="Inviter un formateur"
            description="Il reçoit un email et retrouve l'invitation dans son Espace formateur."
          >
            <form onSubmit={sendInvitation} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-email">Email</Label>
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
                <Textarea id="invite-message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>
              {atLimit && (
                <p className="rounded-xl bg-amber-500/10 p-3 text-amber-800 text-sm dark:text-amber-300">
                  Vous avez atteint le nombre de formateurs de votre offre : passez à une offre supérieure pour en
                  inviter.
                </p>
              )}
              <Button type="submit" className="rounded-full" disabled={sending || !normalizedEmail}>
                {sending ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="mr-1.5 size-4" aria-hidden="true" />
                )}
                Envoyer l&apos;invitation
              </Button>
            </form>
          </Surface>

          {data.invitations.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle>En attente · {data.invitations.length}</SectionTitle>
              <ListGroup>
                {data.invitations.map((inv) => (
                  <li key={inv.id} className="flex items-center gap-3 py-2.5 pr-2 pl-4">
                    <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{inv.email}</span>
                      <span className="block text-muted-foreground text-xs">
                        Expire le {formatDate(inv.expires_at)}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 rounded-full text-muted-foreground"
                      aria-label={`Annuler l'invitation de ${inv.email}`}
                      onClick={() => revoke(inv)}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ListGroup>
            </section>
          )}
        </aside>
      </div>
      {confirmDialog}
    </div>
  );
}
