"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";

import {
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  Clock,
  Eye,
  IdCard,
  Mail,
  Plus,
  Presentation,
  Upload,
  X,
} from "lucide-react";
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
import { DOCUMENT_STATUS as CANDIDATE_DOC_STATUS, documentStatus } from "@/lib/candidate/candidate";
import {
  becomeTrainer,
  currentTrainerDoc,
  fetchMyTrainerSpace,
  leaveTrainingCenter,
  respondTrainerInvitation,
  SHARED_TRAINER_DOC_TYPES,
  trainerSpecialties,
} from "@/lib/candidate/trainer";
import { supabase } from "@/lib/supabase/supabaseClient";
import { TRAINER_APPLICATION_STATUS, toastError, toneClass, trainerRequirements } from "@/lib/training/catalog";
import { documentLabel, formatDate, isPast, openTrainingDocument } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import {
  EmptyState,
  ListGroup,
  ListRow,
  Meter,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  Stat,
  StatusPill,
} from "../../_components/space-ui";
import { SpecialtyPickerDialog, TrainerDocDialog } from "./_components/trainer-dialogs";

const badges = (map) =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, className: toneClass(v.tone) }]));

/** Statut d'une spécialité ou d'un justificatif formateur. */
const TRAINER_STATUS = badges({
  verified: { tone: "success", label: "Vérifiée" },
  pending: { tone: "warning", label: "En vérification" },
  rejected: { tone: "danger", label: "Refusée" },
  expired: { tone: "muted", label: "À renouveler" },
  missing: { tone: "muted", label: "À envoyer" },
});

const docState = (doc) => {
  if (!doc) return "missing";
  if (doc.status === "verified" && isPast(doc.expires_at)) return "expired";
  return TRAINER_STATUS[doc.status] ? doc.status : "pending";
};

/** Couleur de l'icône selon le statut. */
const STATUS_TILE = {
  verified: "bg-green-500/10 text-green-600 dark:text-green-400",
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400",
  expired: "bg-muted text-muted-foreground",
  missing: "bg-muted text-muted-foreground",
};

/** Pastille d'état d'un justificatif : coche, horloge, croix ou cercle vide. */
function StateMark({ state }) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full",
        state === "verified" && "bg-green-500 text-white",
        state === "pending" && "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        state === "rejected" && "bg-red-500 text-white",
        (state === "missing" || state === "expired") && "border-2 border-muted-foreground/30 border-dashed",
      )}
      aria-hidden="true"
    >
      {state === "verified" && <Check className="size-3.5" strokeWidth={3} />}
      {state === "pending" && <Clock className="size-3.5" />}
      {state === "rejected" && <X className="size-3.5" strokeWidth={3} />}
    </span>
  );
}

/** Invitation d'un centre : carte mise en avant, accepter ou refuser. */
function InvitationCard({ invitation, busy, onAccept, onDecline }) {
  const center = invitation.training_centers;
  return (
    <section
      aria-label={`Invitation de ${center?.name ?? "un centre"}`}
      className="flex flex-col gap-4 rounded-2xl bg-primary/6 p-4 ring-1 ring-primary/20 ring-inset sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Mail className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-[0.9375rem] tracking-[-0.005em]">
            {center?.name ?? "Un centre de formation"} vous invite
          </p>
          <p className="mt-0.5 text-muted-foreground text-sm">
            {[center?.city, `Valable jusqu'au ${formatDate(invitation.expires_at)}`].filter(Boolean).join(" · ")}
          </p>
          {invitation.message && (
            <p className="mt-2 border-primary/30 border-l-2 pl-3 text-sm italic leading-relaxed">
              {invitation.message}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button variant="ghost" className="flex-1 rounded-full sm:flex-none" disabled={busy} onClick={onDecline}>
          Refuser
        </Button>
        <Button className="flex-1 rounded-full sm:flex-none" disabled={busy} onClick={onAccept}>
          Accepter
        </Button>
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Créez votre espace", text: "Il s'ajoute à votre profil candidat, sans rien changer à vos candidatures." },
  { title: "Ajoutez vos spécialités", text: "SSIAP, SST, APS… et envoyez leurs justificatifs pour vérification." },
  { title: "Formez dans des centres", text: "Acceptez les invitations des centres ou postulez à leurs offres." },
];

export default function TrainerSpacePage() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);
  // Spécialités choisies dont aucun justificatif n'est encore envoyé (rien en base avant le premier envoi)
  const [drafts, setDrafts] = useState([]);
  const [picker, setPicker] = useState(false);
  const [docTarget, setDocTarget] = useState(null);

  const load = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setState({ userId: user.id, ...(await fetchMyTrainerSpace(user.id, user.email)) });
    } catch (e) {
      console.error("[candidat] espace formateur :", e);
      toast.error("Impossible de charger votre espace formateur.");
      setState({ error: true });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return <PageSkeleton />;
  if (state.error)
    return <EmptyState icon={Presentation} title="Espace indisponible" description="Réessayez dans un instant." />;

  const { userId, trainer, invitations, profile, categories, groups, applications } = state;

  async function run(key, action, success) {
    setBusy(key);
    try {
      await action();
      if (success) toast.success(success);
      await load();
    } catch (e) {
      console.warn("[candidat] espace formateur :", e);
      toastError(e, "L'opération a échoué. Réessayez.");
    } finally {
      setBusy(null);
    }
  }

  const invitationsSection = invitations.length > 0 && (
    <section className="flex flex-col gap-3">
      <SectionTitle>{invitations.length > 1 ? `${invitations.length} invitations` : "Invitation"}</SectionTitle>
      {invitations.map((inv) => (
        <InvitationCard
          key={inv.id}
          invitation={inv}
          busy={busy === inv.id}
          onDecline={() => setConfirm({ kind: "decline", invitation: inv })}
          onAccept={() =>
            run(
              inv.id,
              () => respondTrainerInvitation(inv.id, true),
              `Vous avez rejoint ${inv.training_centers?.name ?? "le centre"}.`,
            )
          }
        />
      ))}
      {!trainer && (
        <p className="px-1 text-muted-foreground text-sm">Accepter une invitation crée votre espace formateur.</p>
      )}
    </section>
  );

  const dialog = (
    <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {confirm?.kind === "decline"
              ? "Refuser l'invitation ?"
              : `Quitter ${confirm?.link?.training_centers?.name ?? "ce centre"} ?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {confirm?.kind === "decline"
              ? `${confirm?.invitation?.training_centers?.name ?? "Le centre"} devra vous inviter à nouveau.`
              : "Vous ne pourrez plus être assigné à ses formations. Le centre pourra vous inviter à nouveau."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={() => {
              const c = confirm;
              setConfirm(null);
              if (c.kind === "decline")
                run(c.invitation.id, () => respondTrainerInvitation(c.invitation.id, false), "Invitation refusée.");
              else
                run(
                  c.link.center_id,
                  () => leaveTrainingCenter(userId, c.link.center_id),
                  "Vous avez quitté ce centre.",
                );
            }}
          >
            {confirm?.kind === "decline" ? "Refuser" : "Quitter"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (!trainer)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Espace formateur" />
        {invitationsSection}
        <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-xs">
          <div
            className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/15 to-transparent"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-6 p-6 sm:p-8">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
              <Presentation className="size-7" aria-hidden="true" />
            </span>
            <div className="max-w-xl">
              <h2 className="font-semibold text-2xl leading-tight tracking-[-0.02em]">Vous formez aussi ?</h2>
              <p className="mt-2 text-muted-foreground leading-relaxed">
                Faites vérifier vos spécialités et travaillez avec des centres de formation, depuis le même compte.
              </p>
            </div>
            <ol className="grid gap-3 sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="rounded-2xl bg-muted/50 p-4">
                  <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary text-sm tabular-nums">
                    {i + 1}
                  </span>
                  <p className="mt-3 font-medium text-[0.9375rem]">{step.title}</p>
                  <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{step.text}</p>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                className="rounded-full"
                disabled={busy === "become"}
                onClick={() => run("become", () => becomeTrainer(userId), "Votre espace formateur est créé.")}
              >
                Créer mon espace formateur
                <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
              </Button>
              <Button asChild variant="ghost" size="lg" className="rounded-full">
                <Link href="/dashboard/candidat/formateur/offres">Voir les offres de formateur</Link>
              </Button>
            </div>
          </div>
        </section>
        {dialog}
      </div>
    );

  const docs = trainer.trainer_documents ?? [];
  const saved = trainerSpecialties(trainer.trainer_category_status ?? [], categories, groups);
  const savedCodes = new Set(saved.map((s) => s.code));
  const specialties = [
    ...saved,
    ...drafts
      .filter((d) => !savedCodes.has(d.code))
      .map((d) => ({ code: d.code, category: d.category, label: d.label, status: "missing" })),
  ];
  const name = [profile?.firstname, profile?.lastname].filter(Boolean).join(" ");
  const openDoc = (type, specialty) =>
    setDocTarget({
      type,
      specialty: specialty?.code ?? null,
      specialtyLabel: specialty?.label,
      current: currentTrainerDoc(docs, type, specialty?.code ?? null),
    });
  const centers = (trainer.center_trainers ?? []).filter((l) => l.status === "active");
  const sharedDocs = SHARED_TRAINER_DOC_TYPES.map((type) => ({ type, doc: currentTrainerDoc(docs, type) })).filter(
    ({ type }) => specialties.some((s) => trainerRequirements(s.category).includes(type)),
  );

  const specialtyState = (sp) =>
    sp.status === "verified" && isPast(sp.expires_at) ? "expired" : TRAINER_STATUS[sp.status] ? sp.status : "pending";
  const verifiedCount = specialties.filter((sp) => specialtyState(sp) === "verified").length;
  const openApplications = applications.filter((a) => a.status === "applied").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Espace formateur"
        description="Faites vérifier vos spécialités, suivez vos centres et postulez aux offres de formateur."
        actions={
          <>
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/dashboard/candidat/formateur/offres">
                <Briefcase className="mr-1.5 size-4" aria-hidden="true" />
                Offres de formateur
              </Link>
            </Button>
            <Button className="rounded-full" onClick={() => setPicker(true)}>
              <Plus className="mr-1.5 size-4" aria-hidden="true" />
              Ajouter une spécialité
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Stat
            label="Spécialités vérifiées"
            value={specialties.length ? `${verifiedCount}/${specialties.length}` : "0"}
          />
        </div>
        <Stat label={centers.length > 1 ? "Centres" : "Centre"} value={centers.length} />
        <Stat label="Candidatures en attente" value={openApplications} href="/dashboard/candidat/formateur/offres" />
      </div>

      {invitationsSection}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-3">
            <SectionTitle>Spécialités</SectionTitle>
            {specialties.map((sp) => {
              const required = trainerRequirements(sp.category).filter((t) => !SHARED_TRAINER_DOC_TYPES.includes(t));
              const state = specialtyState(sp);
              // Justificatifs communs exigés par cette spécialité et pas encore envoyés : rappelés ici
              const sharedMissing = trainerRequirements(sp.category).filter(
                (t) => SHARED_TRAINER_DOC_TYPES.includes(t) && !currentTrainerDoc(docs, t),
              );
              const types = [...required, ...sharedMissing];
              const docOf = (type) =>
                currentTrainerDoc(docs, type, SHARED_TRAINER_DOC_TYPES.includes(type) ? null : sp.code);
              const done = types.filter((t) => docState(docOf(t)) === "verified").length;
              return (
                <section
                  key={sp.code}
                  aria-label={sp.label}
                  className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs sm:p-5"
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-xl",
                        STATUS_TILE[state] ?? STATUS_TILE.missing,
                      )}
                    >
                      <Presentation className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-[1.0625rem] leading-snug tracking-[-0.01em]">{sp.label}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <StatusPill map={TRAINER_STATUS} status={state} />
                        {sp.expires_at && (
                          <span
                            className={cn(
                              "text-xs",
                              isPast(sp.expires_at) ? "text-red-600 dark:text-red-400" : "text-muted-foreground",
                            )}
                          >
                            Jusqu'au {formatDate(sp.expires_at)}
                          </span>
                        )}
                      </div>
                    </div>
                    {types.length > 0 && (
                      <span
                        className={cn(
                          "shrink-0 font-semibold text-sm tabular-nums",
                          done === types.length ? "text-green-600 dark:text-green-400" : "text-muted-foreground",
                        )}
                      >
                        {done}/{types.length}
                      </span>
                    )}
                  </div>
                  {sp.status === "missing" && (
                    <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2 text-muted-foreground text-sm">
                      Envoyez ses justificatifs : la vérification démarre au premier envoi.
                    </p>
                  )}
                  {sp.status === "rejected" && sp.rejection_reason && (
                    <p className="mt-3 rounded-xl bg-red-500/8 px-3 py-2 text-red-700 text-sm dark:text-red-300">
                      {sp.rejection_reason}
                    </p>
                  )}
                  {types.length === 0 ? (
                    <p className="mt-3 text-muted-foreground text-sm">Seuls les justificatifs communs sont exigés.</p>
                  ) : (
                    <>
                      <Meter
                        value={done}
                        max={types.length}
                        label={`Justificatifs vérifiés pour ${sp.label}`}
                        goal
                        className="mt-4"
                      />
                      <ul className="-mx-2 mt-2">
                        {types.map((type) => (
                          <DocRow key={type} type={type} doc={docOf(type)} onSend={() => openDoc(type, sp)} />
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              );
            })}
            <button
              type="button"
              onClick={() => setPicker(true)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-2xl border-2 border-border/70 border-dashed px-6 text-center outline-none transition-[background-color,transform] duration-150 hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.99] [-webkit-tap-highlight-color:transparent]",
                specialties.length === 0 ? "flex-col py-12" : "py-4 font-medium text-muted-foreground text-sm",
              )}
            >
              {specialties.length === 0 ? (
                <>
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Plus className="size-6" aria-hidden="true" />
                  </span>
                  <span className="mt-1 font-semibold">Ajoutez votre première spécialité</span>
                  <span className="max-w-sm text-muted-foreground text-sm">
                    Une formation que vous dispensez : WeSafe vous indique les justificatifs à envoyer.
                  </span>
                </>
              ) : (
                <>
                  <Plus className="size-4" aria-hidden="true" />
                  Ajouter une spécialité
                </>
              )}
            </button>
          </section>

          {sharedDocs.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle>Justificatifs communs</SectionTitle>
              <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-xs sm:p-5">
                <p className="text-muted-foreground text-sm">Valables pour toutes vos spécialités.</p>
                <ul className="-mx-2 mt-2">
                  {sharedDocs.map(({ type, doc }) => (
                    <DocRow key={type} type={type} doc={doc} onSend={() => openDoc(type, null)} />
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-3">
            <SectionTitle>Identité</SectionTitle>
            <Link
              href="/dashboard/candidat/documents"
              className="flex items-center gap-3.5 rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition-colors duration-200 hover:bg-muted/40 active:bg-muted active:duration-0"
            >
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-xl",
                  STATUS_TILE[documentStatus(profile?.id_verification_status)],
                )}
              >
                <IdCard className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[0.9375rem]">Pièce d'identité</span>
                <span className="block text-muted-foreground text-xs">Celle de votre profil candidat</span>
                <StatusPill
                  map={CANDIDATE_DOC_STATUS}
                  status={documentStatus(profile?.id_verification_status)}
                  className="mt-1.5"
                />
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
            </Link>
          </section>

          <section className="flex flex-col gap-3">
            <SectionTitle>Mes centres</SectionTitle>
            <ListGroup>
              {centers.length === 0 ? (
                <ListRow
                  icon={Building2}
                  iconTone="bg-muted text-muted-foreground"
                  title="Aucun centre"
                  subtitle="Un centre peut vous inviter ou vous recruter via une offre."
                />
              ) : (
                centers.map((l) => (
                  <li key={l.center_id} className="flex items-center gap-3.5 px-4 py-3.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                      <Building2 className="size-[1.125rem]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-[0.9375rem]">
                        {l.training_centers?.name ?? "Centre de formation"}
                      </span>
                      <span className="block truncate text-muted-foreground text-sm">
                        {[l.training_centers?.city, l.started_at && `Depuis le ${formatDate(l.started_at)}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="shrink-0 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      disabled={busy === l.center_id}
                      onClick={() => setConfirm({ kind: "leave", link: l })}
                    >
                      Quitter
                    </Button>
                  </li>
                ))
              )}
            </ListGroup>
          </section>

          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <Link
                  href="/dashboard/candidat/formateur/offres"
                  className="font-medium text-primary text-sm transition-opacity hover:opacity-80 active:opacity-60"
                >
                  Voir les offres
                </Link>
              }
            >
              Mes candidatures
            </SectionTitle>
            <ListGroup>
              {applications.length === 0 ? (
                <ListRow
                  href="/dashboard/candidat/formateur/offres"
                  icon={Briefcase}
                  title="Postuler à une offre"
                  subtitle="Les centres recrutent des formateurs."
                />
              ) : (
                applications.map((a) => (
                  <ListRow
                    key={a.id}
                    href={
                      a.trainer_job_offers?.id
                        ? `/dashboard/candidat/formateur/offres/${a.trainer_job_offers.id}`
                        : undefined
                    }
                    icon={Presentation}
                    title={a.trainer_job_offers?.title ?? "Offre de formateur"}
                    subtitle={[a.trainer_job_offers?.training_centers?.name, a.trainer_job_offers?.city]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    <StatusPill map={TRAINER_APPLICATION_STATUS} status={a.status} className="mt-1.5" />
                  </ListRow>
                ))
              )}
            </ListGroup>
          </section>
        </div>
      </div>

      {dialog}
      <SpecialtyPickerDialog
        open={picker}
        onOpenChange={setPicker}
        categories={categories}
        groups={groups}
        added={new Set(specialties.map((s) => s.code))}
        onPick={(option) => {
          setPicker(false);
          setDrafts((prev) => [...prev, option]);
        }}
      />
      <TrainerDocDialog
        target={docTarget}
        trainer={trainer}
        name={name}
        onClose={() => setDocTarget(null)}
        onDone={() => {
          setDocTarget(null);
          load();
        }}
      />
    </div>
  );
}

const SEND_LABEL = { missing: "Envoyer", rejected: "Renvoyer", expired: "Renouveler", pending: "Remplacer" };

/** Un justificatif : état, échéance ou motif de refus, aperçu et action d'envoi. */
function DocRow({ type, doc, onSend }) {
  const state = docState(doc);
  const label = documentLabel(type);
  const urgent = ["missing", "rejected", "expired"].includes(state);
  const detail =
    doc?.status === "rejected" && doc.rejection_reason
      ? { text: doc.rejection_reason, className: "text-red-600 dark:text-red-400" }
      : doc?.expires_at
        ? isPast(doc.expires_at)
          ? { text: `Expiré le ${formatDate(doc.expires_at)}`, className: "text-red-600 dark:text-red-400" }
          : { text: `Expire le ${formatDate(doc.expires_at)}`, className: "text-muted-foreground" }
        : state === "pending"
          ? { text: "En vérification", className: "text-amber-600 dark:text-amber-400" }
          : null;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2.5">
      <StateMark state={state} />
      <span className="min-w-0 flex-1 basis-40">
        <span className={cn("block text-sm", urgent ? "font-medium" : "text-muted-foreground")}>{label}</span>
        {detail && <span className={cn("block text-xs", detail.className)}>{detail.text}</span>}
      </span>
      <span className="ml-9 flex shrink-0 items-center gap-1 sm:ml-0">
        {doc?.file_path && (
          <Button
            size="icon"
            variant="ghost"
            className="size-8 rounded-full"
            onClick={() => openTrainingDocument(doc.file_path, label)}
            aria-label={`Voir : ${label}`}
          >
            <Eye className="size-4" aria-hidden="true" />
          </Button>
        )}
        {onSend && (
          <Button size="sm" variant={urgent ? "default" : "ghost"} className="h-8 rounded-full" onClick={onSend}>
            {urgent && <Upload className="mr-1 size-3.5" aria-hidden="true" />}
            {SEND_LABEL[state] ?? "Renouveler"}
          </Button>
        )}
      </span>
    </li>
  );
}
