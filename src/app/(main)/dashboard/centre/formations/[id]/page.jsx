"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { ArrowLeft, Pencil, Plus, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  currentUserId,
  FUNDING_OPTIONS,
  fetchCategories,
  formatPrice,
  formatSessionDates,
  locationLabel,
  personName,
  SESSION_STATUS,
  sessionDisplayStatus,
  TRAINING_STATUS,
  toastError,
  toneClass,
  trainerRequirements,
  trainingVisibility,
  upcomingSessions,
} from "@/lib/training/catalog";
import { documentLabel, formatDate } from "@/lib/training/training";

import { StatusBadge } from "../../../formation/_components/training-ui";
import { CenterPageSkeleton } from "../../_components/center-ui";
import { useConfirm } from "../../_components/confirm-dialog";
import { SessionDialog } from "../_components/session-dialog";

function InfoRow({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm">{children || "—"}</dd>
    </div>
  );
}

/** Fiche d'une formation : publication, sessions, formateurs assignés. */
export default function CenterTrainingPage() {
  const { id } = useParams();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [training, setTraining] = useState(null);
  const [category, setCategory] = useState(null);
  const [visibility, setVisibility] = useState(null);
  const [team, setTeam] = useState([]);
  const [verifiedIds, setVerifiedIds] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [sessionDialog, setSessionDialog] = useState({ open: false, session: null });

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("trainings")
      .select("*, training_sessions(*), training_trainers(trainer_id)")
      .eq("id", id)
      .single();
    if (error) {
      toast.error("Formation introuvable.");
      router.replace("/dashboard/centre/formations");
      return;
    }
    const userId = await currentUserId();
    const [cats, { data: vis }, { data: links }, { data: verified }] = await Promise.all([
      fetchCategories().catch(() => []),
      supabase.rpc("center_training_visibility"),
      supabase
        .from("center_trainers")
        .select("trainer_id, trainers(profiles(firstname, lastname))")
        .eq("center_id", userId)
        .eq("status", "active"),
      supabase.rpc("center_trainers_for_category", { p_category: data.category_code }),
    ]);
    setTraining(data);
    setCategory(cats.find((c) => c.code === data.category_code) ?? null);
    setVisibility((vis ?? []).find((v) => v.training_id === id) ?? null);
    setTeam(links ?? []);
    setVerifiedIds(new Set((verified ?? []).filter((r) => r.verified).map((r) => r.trainer_id)));
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  if (!training) return <CenterPageSkeleton />;

  const sessions = [...(training.training_sessions ?? [])].sort((a, b) => b.start_date.localeCompare(a.start_date));
  const upcoming = upcomingSessions(sessions);
  const vis = trainingVisibility(training, visibility);
  const centerVerified = !!visibility?.center_verified;
  const assignedIds = (training.training_trainers ?? []).map((t) => t.trainer_id);
  const teamById = Object.fromEntries(team.map((t) => [t.trainer_id, t]));
  const assignable = team.filter((t) => !assignedIds.includes(t.trainer_id));
  const funding = FUNDING_OPTIONS.filter((f) => (training.funding_options ?? []).includes(f.code));

  // ─── Actions ────────────────────────────────────────────────────────────
  async function setStatus(status, successMessage) {
    setBusy(true);
    const { error } = await supabase.from("trainings").update({ status }).eq("id", id);
    setBusy(false);
    if (error) return toastError(error);
    toast.success(successMessage);
    load();
  }

  function publish() {
    if (!upcoming.length) return toast.error("Ajoutez au moins une session à venir pour publier.");
    setStatus("published", "Formation publiée.");
  }

  async function archive() {
    const ok = await confirm({
      title: "Archiver la formation ?",
      description: "Elle sera retirée du catalogue. Les réservations existantes sont conservées.",
      confirmLabel: "Archiver",
      destructive: true,
    });
    if (ok) setStatus("archived", "Formation archivée.");
  }

  async function remove() {
    const ok = await confirm({
      title: "Supprimer la formation ?",
      description: "La formation et ses sessions seront supprimées définitivement.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("trainings").delete().eq("id", id);
    if (error) {
      return toastError(
        error,
        error.code === "23503"
          ? "Des candidats ont réservé une session : archivez plutôt la formation."
          : "Impossible de supprimer la formation.",
      );
    }
    toast.success("Formation supprimée.");
    router.push("/dashboard/centre/formations");
  }

  async function cancelSession(s) {
    const ok = await confirm({
      title: "Annuler la session ?",
      description: s.seats_taken
        ? "Les inscriptions en cours seront annulées et les candidats prévenus."
        : "La session ne sera plus proposée aux candidats.",
      cancelLabel: "Garder",
      confirmLabel: "Annuler la session",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("training_sessions").update({ status: "cancelled" }).eq("id", s.id);
    if (error) return toastError(error, "Impossible d'annuler la session.");
    toast.success("Session annulée.");
    load();
  }

  async function deleteSession(s) {
    const ok = await confirm({
      title: "Supprimer la session ?",
      description: "Cette action est définitive.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("training_sessions").delete().eq("id", s.id);
    if (error) {
      return toastError(
        error,
        error.code === "23503"
          ? "Des candidats ont réservé cette session : annulez-la plutôt."
          : "Impossible de supprimer la session.",
      );
    }
    toast.success("Session supprimée.");
    load();
  }

  async function assign(trainerId) {
    const { error } = await supabase.from("training_trainers").insert({ training_id: id, trainer_id: trainerId });
    if (error) return toastError(error, error.message || "Impossible d'assigner ce formateur.");
    load();
  }

  async function unassign(trainerId, name) {
    const ok = await confirm({ title: `Retirer ${name} de cette formation ?`, confirmLabel: "Retirer" });
    if (!ok) return;
    const { error } = await supabase
      .from("training_trainers")
      .delete()
      .eq("training_id", id)
      .eq("trainer_id", trainerId);
    if (error) return toastError(error, "Impossible de retirer ce formateur.");
    load();
  }

  // ─── Rendu ──────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/dashboard/centre/formations"
        className="flex w-fit items-center gap-1 text-muted-foreground text-sm hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Mes formations
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">{training.title}</h1>
          <p className="text-muted-foreground text-sm">{category?.label ?? training.category_code}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge map={TRAINING_STATUS} status={training.status} />
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/centre/formations/${id}/modifier`}>
              <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
              Modifier
            </Link>
          </Button>
          {training.status === "draft" && (
            <Button size="sm" onClick={publish} disabled={busy || !centerVerified}>
              Publier
            </Button>
          )}
          {training.status === "archived" && (
            <Button size="sm" onClick={() => setStatus("draft", "Formation remise en brouillon.")} disabled={busy}>
              Remettre en brouillon
            </Button>
          )}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={busy}>
                Plus
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {training.status === "published" && (
                <DropdownMenuItem onSelect={() => setStatus("draft", "Formation repassée en brouillon.")}>
                  Repasser en brouillon
                </DropdownMenuItem>
              )}
              {training.status !== "archived" && <DropdownMenuItem onSelect={archive}>Archiver</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={remove}>
                Supprimer la formation
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className={`rounded-xl p-4 text-sm ${toneClass(vis.tone)}`}>
        <span className="font-semibold">{vis.label}</span> · {vis.message}
        {training.status === "draft" && !centerVerified && (
          <span className="block">Vous pourrez publier dès que votre centre sera vérifié.</span>
        )}
        {training.status === "draft" && centerVerified && !upcoming.length && (
          <span className="block">Ajoutez au moins une session à venir pour publier.</span>
        )}
      </div>

      <section className="rounded-xl border bg-card p-5">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoRow label="Durée">{training.duration_hours ? `${training.duration_hours} h` : null}</InfoRow>
          <InfoRow label="Prix indicatif">{formatPrice(training.price_cents)}</InfoRow>
          <InfoRow label="Financements">{funding.map((f) => f.label).join(", ")}</InfoRow>
          <InfoRow label="Lieu">
            {training.location_type === "remote"
              ? "À distance"
              : [locationLabel(training.location_type), [training.postcode, training.city].filter(Boolean).join(" ")]
                  .filter(Boolean)
                  .join(" · ")}
          </InfoRow>
        </dl>
        {training.description && <p className="mt-4 whitespace-pre-line text-sm">{training.description}</p>}
        {training.prerequisites && (
          <p className="mt-3 whitespace-pre-line text-muted-foreground text-sm">
            <span className="font-medium text-foreground">Prérequis : </span>
            {training.prerequisites}
          </p>
        )}
      </section>

      {/* Sessions */}
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Sessions</h2>
          <Button size="sm" onClick={() => setSessionDialog({ open: true, session: null })}>
            <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
            Ajouter une session
          </Button>
        </div>
        {sessions.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucune session pour l&apos;instant.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dates</TableHead>
                <TableHead>Inscrits</TableHead>
                <TableHead>Inscriptions jusqu&apos;au</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => {
                const status = sessionDisplayStatus(s);
                return (
                  <TableRow key={s.id}>
                    <TableCell>
                      {formatSessionDates(s.start_date, s.end_date)}
                      {s.schedule_details && (
                        <span className="block text-muted-foreground text-xs">{s.schedule_details}</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {s.seats_taken}/{s.capacity}
                    </TableCell>
                    <TableCell>{s.registration_deadline ? formatDate(s.registration_deadline) : "—"}</TableCell>
                    <TableCell>
                      <StatusBadge map={SESSION_STATUS} status={status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {status === "scheduled" && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSessionDialog({ open: true, session: s })}
                          >
                            Modifier
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => cancelSession(s)}>
                            Annuler
                          </Button>
                          {s.seats_taken === 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive"
                              onClick={() => deleteSession(s)}
                            >
                              Supprimer
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Formateurs */}
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <div>
          <h2 className="font-semibold">Formateurs assignés</h2>
          <p className="text-muted-foreground text-sm">
            Facultatif. Documents exigés pour cette catégorie : pièce d&apos;identité
            {trainerRequirements(category).length
              ? `, ${trainerRequirements(category).map(documentLabel).join(", ")}`
              : ""}
            .
          </p>
        </div>
        {assignedIds.length > 0 && (
          <ul className="flex flex-col divide-y">
            {assignedIds.map((trainerId) => {
              const name = personName(teamById[trainerId]?.trainers?.profiles);
              const verified = verifiedIds.has(trainerId);
              return (
                <li key={trainerId} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm">
                    {teamById[trainerId] ? name : "Formateur qui n'est plus rattaché au centre"}
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 font-medium text-xs ${toneClass(verified ? "success" : "warning")}`}
                    >
                      {verified ? "Vérifié" : "Non vérifié pour cette catégorie"}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Retirer ${name}`}
                      onClick={() => unassign(trainerId, name)}
                    >
                      <UserMinus className="size-4" aria-hidden="true" />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {assignable.length > 0 ? (
          <div className="flex items-center gap-2">
            <UserPlus className="size-4 text-muted-foreground" aria-hidden="true" />
            <Select value="" onValueChange={assign}>
              <SelectTrigger className="w-72">
                <SelectValue placeholder="Assigner un formateur" />
              </SelectTrigger>
              <SelectContent>
                {assignable.map((t) => (
                  <SelectItem key={t.trainer_id} value={t.trainer_id}>
                    {personName(t.trainers?.profiles)}
                    {verifiedIds.has(t.trainer_id) ? "" : " (non vérifié)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          team.length === 0 && (
            <p className="text-muted-foreground text-sm">
              Aucun formateur rattaché.{" "}
              <Link href="/dashboard/centre/formateurs" className="text-primary underline-offset-4 hover:underline">
                Inviter un formateur
              </Link>
            </p>
          )
        )}
      </section>

      <SessionDialog
        open={sessionDialog.open}
        onOpenChange={(open) => setSessionDialog((d) => ({ ...d, open }))}
        trainingId={id}
        session={sessionDialog.session}
        onSaved={load}
      />
      {confirmDialog}
    </div>
  );
}
