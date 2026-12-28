"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
  CalendarPlus,
  ChevronDown,
  ClipboardList,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  UserMinus,
  UserPlus,
} from "lucide-react";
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
  StatusPill,
  Surface,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { centerHasAttendanceSheet } from "@/constants/centerPlans";
import { supabase } from "@/lib/supabase/supabaseClient";
import { buildAttendanceSheetHtml } from "@/lib/training/attendance";
import {
  BOOKING_STATUS,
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

import { useConfirm } from "../../_components/confirm-dialog";
import { SessionDialog } from "../_components/session-dialog";
import { TrainingFormDialog } from "../_components/training-form";

function InfoRow({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-medium text-sm">{children || "—"}</dd>
    </div>
  );
}

const MONTH = new Intl.DateTimeFormat("fr-FR", { month: "short" });

/** Pavé de date façon calendrier : jour en grand, mois au-dessus. */
function DateTile({ date, muted }) {
  const d = new Date(`${date}T00:00:00`);
  return (
    <span
      className={`flex w-12 shrink-0 flex-col items-center overflow-hidden rounded-xl border border-border/60 bg-background ${muted ? "opacity-60" : ""}`}
      aria-hidden="true"
    >
      <span className="w-full bg-primary/10 py-0.5 text-center font-semibold text-[0.625rem] text-primary uppercase tracking-wide">
        {MONTH.format(d).replace(".", "")}
      </span>
      <span className="py-1 font-semibold text-lg tabular-nums leading-none tracking-[-0.02em]">{d.getDate()}</span>
    </span>
  );
}

/** Fiche d'une formation : publication, sessions, formateurs assignés. */
/** Inscrits d'une session (en attente et confirmés), avec lien vers leur fiche. */
function SessionAttendees({ rows }) {
  if (rows === undefined) {
    return <div className="h-10 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
  }
  if (!rows.length) {
    return <p className="text-muted-foreground text-sm">Aucun inscrit pour l'instant.</p>;
  }
  return (
    <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
      {rows.map((b) => {
        const name = [b.profiles?.firstname, b.profiles?.lastname].filter(Boolean).join(" ") || "Candidat";
        return (
          <li key={b.id}>
            <Link
              href={`/profile/${b.candidate_id}`}
              target="_blank"
              rel="noopener"
              className="flex items-center gap-3 px-3 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
            >
              {b.profiles?.avatar_url ? (
                // biome-ignore lint/performance/noImgElement: photo Supabase Storage, hors next/image
                <img src={b.profiles.avatar_url} alt="" className="size-8 shrink-0 rounded-full object-cover" />
              ) : (
                <InitialsAvatar name={name} />
              )}
              <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
              <StatusPill map={BOOKING_STATUS} status={b.status} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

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
  const [editOpen, setEditOpen] = useState(false);
  const [openSessionId, setOpenSessionId] = useState(null);
  const [attendees, setAttendees] = useState({});

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("trainings")
      .select(
        "*, training_sessions(*), training_trainers(trainer_id), training_centers(name, nda_number, postcode, city, subscription_status)",
      )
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

  // ?modifier=1 (ancienne page /modifier) ou ?session=1 (brouillon tout juste créé) : ouvre la bonne modale
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get("modifier") === "1" ? "edit" : params.get("session") === "1" ? "session" : null;
    if (!action) return;
    if (action === "edit") setEditOpen(true);
    else setSessionDialog({ open: true, session: null });
    router.replace(`/dashboard/centre/formations/${id}`, { scroll: false });
  }, [id, router]);

  if (!training) return <PageSkeleton />;

  // À venir d'abord (de la plus proche à la plus lointaine), puis passées et annulées (récentes d'abord)
  const upcoming = upcomingSessions(training.training_sessions ?? []);
  const others = (training.training_sessions ?? [])
    .filter((s) => !upcoming.includes(s))
    .sort((a, b) => b.start_date.localeCompare(a.start_date));
  const sessions = [...upcoming, ...others];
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

  // ─── Liste d'émargement (Plus, Premium) ─────────────────────────────────
  const attendanceUnlocked = centerHasAttendanceSheet(training.training_centers?.subscription_status);

  async function printAttendance(s) {
    if (!attendanceUnlocked) {
      router.push("/dashboard/abonnement-centre");
      return;
    }
    // Fenêtre ouverte tout de suite (au clic) pour ne pas être bloquée par le navigateur
    const win = window.open("", "_blank");
    if (!win) return toast.error("Autorisez les fenêtres pop-up pour imprimer la liste d'émargement.");
    win.document.write("<p style='font-family:sans-serif;padding:24px'>Préparation de la liste d'émargement…</p>");
    const { data, error } = await supabase
      .from("training_bookings")
      .select("profiles(firstname, lastname)")
      .eq("session_id", s.id)
      .eq("status", "confirmed");
    if (error) {
      win.close();
      return toastError(error, "Impossible de générer la liste d'émargement.");
    }
    const assigned = new Set((training.training_trainers ?? []).map((t) => t.trainer_id));
    const trainerNames = team
      .filter((t) => assigned.has(t.trainer_id))
      .map((t) => [t.trainers?.profiles?.firstname, t.trainers?.profiles?.lastname].filter(Boolean).join(" "));
    const html = buildAttendanceSheetHtml({
      center: training.training_centers,
      training,
      session: s,
      attendees: (data ?? []).map((b) => b.profiles).filter(Boolean),
      trainerNames,
    });
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    // Laisse le temps à la mise en page avant d'ouvrir l'impression (« Enregistrer en PDF »)
    setTimeout(() => win.print(), 300);
  }

  // ─── Inscrits d'une session (dépliée au clic) ──────────────────────────
  async function toggleSession(s) {
    if (openSessionId === s.id) return setOpenSessionId(null);
    setOpenSessionId(s.id);
    const { data, error } = await supabase
      .from("training_bookings")
      .select("id, candidate_id, status, profiles(firstname, lastname, avatar_url)")
      .eq("session_id", s.id)
      .in("status", ["pending", "confirmed"])
      .order("created_at", { ascending: true });
    if (error) {
      toastError(error, "Impossible de charger les inscrits.");
      setAttendees((a) => ({ ...a, [s.id]: [] }));
      return;
    }
    setAttendees((a) => ({ ...a, [s.id]: data ?? [] }));
  }

  // ─── Rendu ──────────────────────────────────────────────────────────────
  const addSession = () => setSessionDialog({ open: true, session: null });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/dashboard/centre/formations", label: "Mes formations" }}
        title={training.title}
        meta={<StatusPill map={TRAINING_STATUS} status={training.status} />}
        description={category?.label ?? training.category_code}
        actions={
          <>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
              Modifier
            </Button>
            {training.status === "draft" && (
              <Button size="sm" className="rounded-full" onClick={publish} disabled={busy || !centerVerified}>
                Publier
              </Button>
            )}
            {training.status === "archived" && (
              <Button
                size="sm"
                className="rounded-full"
                onClick={() => setStatus("draft", "Formation remise en brouillon.")}
                disabled={busy}
              >
                Remettre en brouillon
              </Button>
            )}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 rounded-full"
                  disabled={busy}
                  aria-label="Plus d'actions"
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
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
          </>
        }
      />

      <div
        className={`flex items-start gap-3 rounded-2xl p-4 text-sm ring-1 ring-current/10 ring-inset ${toneClass(vis.tone)}`}
      >
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
        <p>
          <span className="font-semibold">{vis.label}</span> · {vis.message}
          {training.status === "draft" && !centerVerified && (
            <span className="block">Vous pourrez publier dès que votre centre sera vérifié.</span>
          )}
          {training.status === "draft" && centerVerified && !upcoming.length && (
            <span className="block">Ajoutez au moins une session à venir pour publier.</span>
          )}
        </p>
      </div>

      <Surface>
        <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          <InfoRow label="Durée">{training.duration_hours ? `${training.duration_hours} h` : null}</InfoRow>
          <InfoRow label="Prix indicatif">{formatPrice(training.price_cents)}</InfoRow>
          <InfoRow label="Financements">{funding.map((f) => f.badge).join(" · ")}</InfoRow>
          <InfoRow label="Lieu">
            {training.location_type === "remote"
              ? "À distance"
              : [locationLabel(training.location_type), [training.postcode, training.city].filter(Boolean).join(" ")]
                  .filter(Boolean)
                  .join(" · ")}
          </InfoRow>
        </dl>
        {(training.description || training.prerequisites) && (
          <div className="mt-5 border-border/60 border-t pt-5">
            <div className="flex max-w-prose flex-col gap-3 text-sm leading-relaxed">
              {training.description && <p className="whitespace-pre-line">{training.description}</p>}
              {training.prerequisites && (
                <p className="whitespace-pre-line text-muted-foreground">
                  <span className="font-medium text-foreground">Prérequis : </span>
                  {training.prerequisites}
                </p>
              )}
            </div>
          </div>
        )}
      </Surface>

      {/* Sessions */}
      <div className="flex flex-col gap-3">
        <SectionTitle
          action={
            sessions.length > 0 && (
              <Button size="sm" className="rounded-full" onClick={addSession}>
                <Plus className="mr-1 size-3.5" aria-hidden="true" />
                Ajouter une session
              </Button>
            )
          }
        >
          Sessions
        </SectionTitle>
        {sessions.length === 0 ? (
          <EmptyState
            icon={CalendarPlus}
            title="Aucune session pour l'instant"
            description="Programmez une session pour que les candidats puissent réserver leur place."
            action={
              <Button size="sm" className="rounded-full" onClick={addSession}>
                <Plus className="mr-1 size-3.5" aria-hidden="true" />
                Ajouter une session
              </Button>
            }
          />
        ) : (
          <ListGroup>
            {sessions.map((s) => {
              const status = sessionDisplayStatus(s);
              const active = status === "scheduled";
              return (
                <li key={s.id}>
                  <div className="flex items-center gap-4 px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSession(s)}
                      aria-expanded={openSessionId === s.id}
                      className="-my-1 -ml-1 flex min-w-0 flex-1 items-center gap-4 rounded-xl p-1 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0"
                    >
                      <DateTile date={s.start_date} muted={!active} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[0.9375rem] tracking-[-0.005em]">
                          {formatSessionDates(s.start_date, s.end_date)}
                          <span className="ml-2 font-normal text-muted-foreground text-sm tabular-nums sm:hidden">
                            {s.seats_taken}/{s.capacity}
                          </span>
                        </p>
                        <p className="truncate text-muted-foreground text-sm">
                          {[
                            s.schedule_details,
                            s.registration_deadline && `Inscriptions jusqu'au ${formatDate(s.registration_deadline)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                      <span className="hidden w-32 shrink-0 flex-col gap-1.5 sm:flex">
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {s.seats_taken}/{s.capacity} inscrits
                        </span>
                        <Meter value={s.seats_taken} max={s.capacity} label="Places réservées" />
                      </span>
                      <ChevronDown
                        className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${openSessionId === s.id ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {active ? (
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0 rounded-full"
                            aria-label={`Actions pour la session du ${formatSessionDates(s.start_date, s.end_date)}`}
                          >
                            <MoreHorizontal className="size-4" aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setSessionDialog({ open: true, session: s })}>
                            Modifier la session
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => cancelSession(s)}>Annuler la session</DropdownMenuItem>
                          {s.seats_taken === 0 && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => deleteSession(s)}>
                                Supprimer
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <StatusPill map={SESSION_STATUS} status={status} />
                    )}
                  </div>
                  {openSessionId === s.id && (
                    <div className="flex flex-col gap-3 border-border/60 border-t bg-muted/20 px-4 py-4">
                      <SessionAttendees rows={attendees[s.id]} />
                      {status !== "cancelled" && (
                        <div className="flex flex-wrap items-center gap-3">
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-full"
                            onClick={() => printAttendance(s)}
                          >
                            {attendanceUnlocked ? (
                              <ClipboardList className="mr-1.5 size-3.5" aria-hidden="true" />
                            ) : (
                              <Lock className="mr-1.5 size-3.5" aria-hidden="true" />
                            )}
                            Liste d'émargement (PDF)
                          </Button>
                          {!attendanceUnlocked && (
                            <span className="text-muted-foreground text-xs">
                              Incluse dans les offres Plus et Premium.
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ListGroup>
        )}
      </div>

      {/* Formateurs */}
      <Surface
        title="Formateurs assignés"
        description={`Facultatif. Documents exigés pour cette catégorie : pièce d'identité${
          trainerRequirements(category).length ? `, ${trainerRequirements(category).map(documentLabel).join(", ")}` : ""
        }.`}
      >
        {assignedIds.length > 0 && (
          <ul className="-mt-1 mb-4 flex flex-col divide-y divide-border/60">
            {assignedIds.map((trainerId) => {
              const name = personName(teamById[trainerId]?.trainers?.profiles);
              const verified = verifiedIds.has(trainerId);
              return (
                <li key={trainerId} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm">
                    {teamById[trainerId] ? name : "Formateur qui n'est plus rattaché au centre"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Pill className={toneClass(verified ? "success" : "warning")}>
                      {verified ? "Vérifié" : "Non vérifié pour cette catégorie"}
                    </Pill>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-full text-muted-foreground"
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
          <Select value="" onValueChange={assign}>
            <SelectTrigger className="w-full rounded-full sm:w-72" aria-label="Assigner un formateur">
              <span className="flex items-center gap-2 text-muted-foreground">
                <UserPlus className="size-4" aria-hidden="true" />
                <SelectValue placeholder="Assigner un formateur" />
              </span>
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
      </Surface>

      <TrainingFormDialog open={editOpen} onOpenChange={setEditOpen} trainingId={id} onSaved={() => load()} />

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
