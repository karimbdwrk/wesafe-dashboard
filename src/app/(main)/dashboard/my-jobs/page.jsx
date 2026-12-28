"use client";

import { useEffect, useRef, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { Briefcase, CalendarDays, MapPin, Pencil, Plus, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  ListGroup,
  PageHeader,
  Pill,
  Segmented,
  SelectableRow,
  SplitView,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { ShareJobButton } from "@/components/jobs/share-job-button";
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
import { ht } from "@/lib/billing/format";
import { awaitPayment, paymentRecorded, takePaymentStart } from "@/lib/billing/payment-return";
import { SPONSORSHIP } from "@/lib/billing/plans";
import { useStartCheckout } from "@/lib/billing/start-checkout";
import { fetchJobQuota } from "@/lib/job-quota";
import { logActivity } from "@/lib/supabase/activity";
import { supabase } from "@/lib/supabase/supabaseClient";

import {
  CONTRACT_LABEL,
  formatDate,
  getCatAcronym,
  getCatLabel,
  isSponsorshipActive,
  JobBadges,
  JobDetailSections,
  LM_PILL,
  STATUS_CONFIG,
} from "../_components/job-details";
import { JobFormDialog } from "./_components/job-form";
import { JobStatusDialog } from "./_components/status-dialog";

const JOBS_PER_PAGE = 20;
/** Sponsoring : prix HT de la grille (src/lib/billing/plans.ts). */
const SPONSORSHIP_PRICES = Object.fromEntries(
  Object.entries(SPONSORSHIP).map(([key, s]) => [key, { amount: s.priceHT, label: s.label }]),
);
const FILTERS = [
  { key: "all", label: "Toutes" },
  { key: "published", label: "Publiées" },
  { key: "draft", label: "Brouillons" },
  { key: "archived", label: "Archivées" },
];

function JobDetail({ job, onEdit, onToggleStatus, onDelete, onSponsor }) {
  const sponsorActive = isSponsorshipActive(job);
  return (
    <article className="flex flex-col">
      <header className="flex flex-col gap-3 px-6 pt-6 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill map={STATUS_CONFIG} status={job.status} />
          <JobBadges job={job} />
        </div>
        <h2 className="font-semibold text-[1.375rem] leading-tight tracking-[-0.02em]">{job.title}</h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
          {job.category && <span>{getCatLabel(job.category)}</span>}
          {job.contract_type && <span>{CONTRACT_LABEL[job.contract_type] ?? job.contract_type.toUpperCase()}</span>}
          {job.city && (
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden="true" />
              {job.city}
              {job.department_code && ` (${job.department_code})`}
            </span>
          )}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="rounded-full"
            disabled={job.status === "archived"}
            onClick={() => onEdit(job)}
          >
            <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
            Modifier
          </Button>
          {job.status === "archived" ? (
            <Button size="sm" className="rounded-full" onClick={() => onToggleStatus(job)}>
              <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
              Remettre en ligne
            </Button>
          ) : (
            <Button
              size="sm"
              variant={job.status === "draft" ? "default" : "outline"}
              className="rounded-full"
              onClick={() => onToggleStatus(job)}
            >
              {job.status === "published" ? "Archiver" : "Publier"}
            </Button>
          )}
          {!job.isLastMinute && job.status !== "archived" && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={sponsorActive}
              onClick={() => onSponsor(job)}
            >
              <Sparkles className="mr-1.5 size-3.5 text-primary" aria-hidden="true" />
              {sponsorActive ? "Sponsorisée" : "Sponsoriser"}
            </Button>
          )}
          {job.status === "published" && <ShareJobButton job={job} variant="pill" />}
          <Button
            size="sm"
            variant="ghost"
            className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onDelete(job)}
          >
            Supprimer
          </Button>
        </div>
      </header>

      <JobDetailSections job={job} />
    </article>
  );
}

export default function CompanyJobsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState(null);
  const [companyActive, setCompanyActive] = useState(false);
  // Quota d'offres calculé en base (null tant qu'il n'est pas chargé)
  const [jobQuota, setJobQuota] = useState(null);

  const [lastMinuteCredits, setLastMinuteCredits] = useState(0);
  const [selectedJob, setSelectedJob] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const pendingJobIdRef = useRef(null);
  // Offre à sponsoriser dès le chargement (?sponsor=<id>, lien de l'app mobile)
  const pendingSponsorRef = useRef(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  // Archivage / remise en ligne en attente de confirmation : { type, job }
  const [statusAction, setStatusAction] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [sponsoringJob, setSponsoringJob] = useState(null);
  const paymentReturnRef = useRef(false);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const startCheckout = useStartCheckout();
  const [sponsorDuration, setSponsorDuration] = useState(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("all");
  const [mobileOpen, setMobileOpen] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: fetchJobs est défini plus bas (appelé une fois, après le retour d'un paiement)
  useEffect(() => {
    if (searchParams.get("new") === "true") {
      setEditingJob(null);
      setSheetOpen(true);
      router.replace("/dashboard/my-jobs");
    }
    // Lien d'un email (/go/offre/<id>) : offre sélectionnée à l'ouverture
    const jobParam = searchParams.get("job");
    if (jobParam) {
      pendingJobIdRef.current = jobParam;
      setMobileOpen(true);
      router.replace("/dashboard/my-jobs");
    }
    const sponsorId = searchParams.get("sponsor");
    if (sponsorId) {
      pendingJobIdRef.current = sponsorId;
      pendingSponsorRef.current = sponsorId;
      router.replace("/dashboard/my-jobs");
    }
    // Retour du paiement : on attend que le webhook ait publié / sponsorisé l'offre, puis on recharge
    const lastMinutePaid = searchParams.get("lastminute_success") === "true";
    const sponsorshipPaid = searchParams.get("sponsorship_success") === "true";
    if ((lastMinutePaid || sponsorshipPaid) && !paymentReturnRef.current) {
      paymentReturnRef.current = true;
      const jobId = searchParams.get("job_id");
      const since = takePaymentStart();
      router.replace("/dashboard/my-jobs");
      awaitPayment({
        pending: lastMinutePaid
          ? "Paiement reçu : publication de votre offre Last Minute…"
          : "Paiement reçu : activation du sponsoring…",
        success: lastMinutePaid ? "Offre Last Minute publiée." : "Offre sponsorisée.",
        slow: "Paiement reçu. La mise à jour de l'offre prend un peu plus de temps : elle apparaîtra dans quelques minutes.",
        read: async () => {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          return paymentRecorded(
            user?.id,
            lastMinutePaid ? "last_minute_oneshot_payment" : "sponsored_job_payment",
            since,
          );
        },
        isDone: Boolean,
        alive: () => aliveRef.current,
      }).then(async () => {
        if (!aliveRef.current) return;
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (jobId) pendingJobIdRef.current = jobId;
        if (user) fetchJobs(user.id);
      });
    }
    if (searchParams.get("cancelled") === "true") {
      const jobId = searchParams.get("job_id");
      const source = searchParams.get("source");
      if (source === "sponsoring" && jobId) {
        pendingJobIdRef.current = jobId;
        toast.info("Paiement annulé", {
          description: "Le sponsoring n'a pas été activé.",
        });
      } else if (jobId) {
        supabase
          .from("jobs")
          .select("*")
          .eq("id", jobId)
          .maybeSingle()
          .then(({ data }) => {
            if (data) {
              setEditingJob(data);
              setSheetOpen(true);
            }
          });
        toast.info("Paiement annulé", {
          description: "Votre offre a été sauvegardée en brouillon. Modifiez-la et republiez quand vous êtes prêt.",
        });
      } else {
        toast.info("Paiement annulé.");
      }
      router.replace("/dashboard/my-jobs");
    }
  }, [searchParams, router]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: fetchJobs is defined below, stable init pattern
  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setCompanyId(user.id);

      const { data: company } = await supabase
        .from("companies")
        .select("name, last_minute_credits, company_status, subscription_status")
        .eq("id", user.id)
        .maybeSingle();
      if (company) {
        setLastMinuteCredits(company.last_minute_credits ?? 0);
        setCompanyActive(company.company_status === "active");
      }

      fetchJobs(user.id);
      refreshQuota();
    }
    init();
  }, []);

  function refreshQuota() {
    fetchJobQuota()
      .then(setJobQuota)
      .catch((e) => console.error("[offres] quota :", e));
  }

  async function fetchJobs(cid) {
    setLoading(true);
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("company_id", cid)
      .order("created_at", { ascending: false });
    if (!error) {
      setJobs(data ?? []);
      const pendingId = pendingJobIdRef.current;
      const target = pendingId ? (data ?? []).find((j) => j.id === pendingId) : null;
      setSelectedJob(target ?? data?.[0] ?? null);
      pendingJobIdRef.current = null;
      if (pendingSponsorRef.current) {
        pendingSponsorRef.current = null;
        openSponsorFromLink(target);
      }
    }
    setLoading(false);
  }

  function handleNew() {
    if (!companyActive) {
      toast.error("Compte en attente de validation", {
        description:
          "Votre compte est en cours de vérification par notre équipe. Vous pourrez publier des offres dès son activation.",
      });
      return;
    }
    if (isJobLimitReached) {
      toast.error("Quota d'offres atteint", {
        description: `Vous avez atteint la limite de ${jobLimit} offre${jobLimit > 1 ? "s" : ""} sur 30 jours. Passez à un abonnement supérieur pour en publier davantage.`,
      });
      return;
    }
    setEditingJob(null);
    setSheetOpen(true);
  }

  function handleEdit(job) {
    setEditingJob(job);
    setSheetOpen(true);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const { error } = await supabase.from("jobs").delete().eq("id", target.id);
    if (error) {
      toast.error("Impossible de supprimer cette offre. Elle est peut-être liée à des candidatures.");
      return;
    }
    setJobs((prev) => {
      const next = prev.filter((j) => j.id !== target.id);
      const maxPage = Math.max(1, Math.ceil(next.length / JOBS_PER_PAGE));
      if (page > maxPage) setPage(maxPage);
      if (selectedJob?.id === target.id) setSelectedJob(next[0] ?? null);
      return next;
    });
    logActivity(companyId, "job_delete", { jobId: target.id, jobTitle: target.title });
    toast.success("Offre supprimée.");
  }

  /** Archiver et remettre en ligne passent par une confirmation (coût annoncé) ; publier un brouillon, non. */
  function handleToggleStatus(job) {
    if (job.status === "published") setStatusAction({ type: "archive", job });
    else if (job.status === "archived") setStatusAction({ type: "republish", job });
    else changeStatus(job, "published");
  }

  async function refreshCredits() {
    if (!companyId) return;
    const { data } = await supabase.from("companies").select("last_minute_credits").eq("id", companyId).maybeSingle();
    if (data) setLastMinuteCredits(data.last_minute_credits ?? 0);
  }

  async function changeStatus(job, newStatus) {
    const { data, error } = await supabase
      .from("jobs")
      .update({ status: newStatus })
      .eq("id", job.id)
      .select("*")
      .maybeSingle();
    if (error) {
      // Refus métier de la base (quota atteint, Last Minute sans crédit ou date passée…)
      toast.error(
        error.code === "P0001" && error.message ? error.message : "Impossible de modifier le statut de cette offre.",
      );
      return false;
    }
    const updated = data ?? { ...job, status: newStatus };
    setJobs((prev) => prev.map((j) => (j.id === job.id ? updated : j)));
    if (selectedJob?.id === job.id) setSelectedJob(updated);
    logActivity(companyId, newStatus === "published" ? "job_publish" : "job_archive", {
      jobId: job.id,
      jobTitle: job.title,
    });
    const republished = job.status === "archived" && newStatus === "published";
    toast.success(
      newStatus === "published" ? (republished ? "Offre remise en ligne." : "Offre publiée.") : "Offre archivée.",
    );
    refreshQuota();
    if (job.isLastMinute && newStatus === "published") refreshCredits();
    return true;
  }

  async function confirmStatusAction(action) {
    setStatusBusy(true);
    const ok = await changeStatus(action.job, action.type === "archive" ? "archived" : "published");
    setStatusBusy(false);
    if (ok) setStatusAction(null);
  }

  /** Last Minute archivée sans crédit : 1 crédit payé à l'unité, le webhook remet l'offre en ligne. */
  async function payLastMinuteRepublish(job) {
    setStatusBusy(true);
    const opened = await startCheckout(
      "/api/stripe/create-lastminute-oneshot",
      { companyId, jobId: job.id },
      { title: "Remettre en ligne votre offre Last Minute" },
    );
    setStatusBusy(false);
    if (opened) setStatusAction(null);
  }

  /** Last Minute dont la date est passée : modification des dates, remise en ligne à l'enregistrement. */
  function editBeforeRepublish(job) {
    setStatusAction(null);
    setEditingJob({ ...job, status: "published" });
    setSheetOpen(true);
  }

  /** Ouverture depuis l'app : formulaire de sponsoring si l'offre s'y prête. */
  function openSponsorFromLink(job) {
    if (!job) {
      toast.error("Offre introuvable.");
    } else if (job.isLastMinute) {
      toast.info("Une offre Last Minute ne peut pas être sponsorisée.");
    } else if (job.status === "archived") {
      toast.info("Remettez l'offre en ligne pour la sponsoriser.");
    } else if (isSponsorshipActive(job)) {
      toast.info(
        `Cette offre est déjà sponsorisée jusqu'au ${new Date(job.sponsorship_date).toLocaleDateString("fr-FR")}.`,
      );
    } else {
      handleSponsor(job);
    }
  }

  function handleSponsor(job) {
    setSponsoringJob(job);
    setSponsorDuration(null);
  }

  async function handleSponsorConfirm() {
    if (!sponsoringJob || !sponsorDuration) return;
    logActivity(companyId, "job_sponsor", {
      jobId: sponsoringJob.id,
      jobTitle: sponsoringJob.title,
      duration: sponsorDuration,
    });
    const opened = await startCheckout(
      "/api/stripe/create-sponsorship-session",
      { companyId, jobId: sponsoringJob.id, duration: sponsorDuration },
      { title: "Sponsoriser votre annonce" },
    );
    if (opened) setSponsoringJob(null);
  }

  function handleSaved(saved, isNew) {
    refreshQuota();
    if (isNew) {
      setJobs((prev) => [saved, ...prev]);
      setPage(1);
      setSelectedJob(saved);
    } else {
      setJobs((prev) => prev.map((j) => (j.id === saved.id ? saved : j)));
      if (selectedJob?.id === saved.id) setSelectedJob(saved);
    }
    setSheetOpen(false);
  }

  const jobLimit = jobQuota?.limit ?? Infinity;
  const recentJobsCount = jobQuota?.used ?? 0;
  const isJobLimitReached = !!jobQuota?.reached;
  const daysUntilSlot = jobQuota?.daysUntilSlot ?? null;

  const visibleJobs = filter === "all" ? jobs : jobs.filter((j) => j.status === filter);
  const totalPages = Math.max(1, Math.ceil(visibleJobs.length / JOBS_PER_PAGE));
  const paginatedJobs = visibleJobs.slice((page - 1) * JOBS_PER_PAGE, page * JOBS_PER_PAGE);
  const canCreate = companyActive && !isJobLimitReached;

  const newButton = (
    <Button onClick={handleNew} className={`rounded-full ${canCreate ? "" : "opacity-60"}`}>
      <Plus className="mr-1 size-4" aria-hidden="true" />
      Nouvelle offre
    </Button>
  );

  const quota = !jobQuota
    ? null
    : jobLimit === Infinity
      ? "Offres illimitées avec votre abonnement."
      : isJobLimitReached
        ? `Quota atteint : prochaine offre possible dans ${daysUntilSlot} jour${daysUntilSlot > 1 ? "s" : ""}.`
        : `${recentJobsCount} sur ${jobLimit} offres publiées ces 30 derniers jours.`;

  return (
    <div className="flex flex-col gap-6 lg:h-[calc(100dvh-7rem)]">
      <PageHeader
        title="Offres d'emploi"
        description={quota}
        actions={
          <>
            <Pill className={LM_PILL}>
              <span className="tabular-nums">{lastMinuteCredits}</span> crédit{lastMinuteCredits !== 1 ? "s" : ""} Last
              Minute
            </Pill>
            {newButton}
          </>
        }
      />

      {loading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Aucune offre pour l'instant"
          description="Créez votre première offre d'emploi pour recevoir des candidatures."
          action={newButton}
        />
      ) : (
        <>
          <Segmented
            label="Filtrer les offres"
            value={filter}
            onChange={(key) => {
              setFilter(key);
              setPage(1);
            }}
            options={FILTERS.map((f) => ({
              ...f,
              count: f.key === "all" ? jobs.length : jobs.filter((j) => j.status === f.key).length,
            }))}
          />
          <SplitView
            detailLabel="Détail de l'offre"
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            empty={
              <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
                Sélectionnez une offre pour voir son détail.
              </div>
            }
            detail={
              selectedJob && (
                <JobDetail
                  job={selectedJob}
                  onEdit={handleEdit}
                  onToggleStatus={handleToggleStatus}
                  onDelete={(job) => setDeleteTarget(job)}
                  onSponsor={handleSponsor}
                />
              )
            }
            list={
              visibleJobs.length === 0 ? (
                <p className="py-10 text-center text-muted-foreground text-sm">Aucune offre dans cette catégorie.</p>
              ) : (
                <>
                  <ListGroup>
                    {paginatedJobs.map((job) => (
                      <SelectableRow
                        key={job.id}
                        selected={selectedJob?.id === job.id}
                        onSelect={() => {
                          setSelectedJob(job);
                          setMobileOpen(true);
                        }}
                        title={job.title}
                        trailing={<StatusPill map={STATUS_CONFIG} status={job.status} />}
                        subtitle={[
                          getCatAcronym(job.category),
                          job.contract_type && (CONTRACT_LABEL[job.contract_type] ?? job.contract_type.toUpperCase()),
                          job.city,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        badges={(job.isLastMinute || isSponsorshipActive(job)) && <JobBadges job={job} />}
                        meta={
                          <span className="flex items-center gap-1">
                            <CalendarDays className="size-3" aria-hidden="true" />
                            {job.start_date
                              ? `Début le ${formatDate(job.start_date)}`
                              : `Créée le ${formatDate(job.created_at)}`}
                          </span>
                        }
                      />
                    ))}
                  </ListGroup>
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between px-1 text-muted-foreground text-sm">
                      <span className="tabular-nums">
                        Page {page} sur {totalPages}
                      </span>
                      <span className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-full"
                          disabled={page === 1}
                          onClick={() => setPage((p) => p - 1)}
                        >
                          Précédente
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-full"
                          disabled={page === totalPages}
                          onClick={() => setPage((p) => p + 1)}
                        >
                          Suivante
                        </Button>
                      </span>
                    </div>
                  )}
                </>
              )
            }
          />
        </>
      )}

      {/* Création / modification : grande modale (plein écran sur mobile) */}
      <JobFormDialog
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        companyId={companyId}
        initialData={editingJob}
        lastMinuteCredits={lastMinuteCredits}
        onCreditsUsed={() => setLastMinuteCredits((c) => Math.max(0, c - 1))}
        onSaved={handleSaved}
        onCheckout={startCheckout}
      />

      <JobStatusDialog
        action={statusAction}
        onClose={() => setStatusAction(null)}
        quota={jobQuota}
        credits={lastMinuteCredits}
        busy={statusBusy}
        onConfirm={confirmStatusAction}
        onPayLastMinute={payLastMinuteRepublish}
        onEditFirst={editBeforeRepublish}
      />

      {/* Sponsoring Dialog */}
      <AlertDialog open={!!sponsoringJob} onOpenChange={(open) => !open && setSponsoringJob(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              Sponsoriser l'offre
            </AlertDialogTitle>
            <AlertDialogDescription>
              <strong className="text-foreground">{sponsoringJob?.title}</strong>
              <br />
              Choisissez une durée de mise en avant en tête de liste.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid grid-cols-3 gap-2 py-2">
            {Object.entries(SPONSORSHIP_PRICES).map(([key, { amount, label }]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSponsorDuration(key)}
                aria-pressed={sponsorDuration === key}
                className={`flex flex-col items-center gap-0.5 rounded-2xl border px-2 py-3 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:duration-0 ${
                  sponsorDuration === key
                    ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                    : "border-border hover:bg-muted active:bg-muted"
                }`}
              >
                <span className="font-semibold text-sm">{label}</span>
                <span className="text-muted-foreground text-xs tabular-nums">{ht(amount)}</span>
              </button>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSponsoringJob(null)}>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={!sponsorDuration} onClick={handleSponsorConfirm}>
              <Sparkles className="mr-1.5 size-3.5" aria-hidden="true" />
              Payer et sponsoriser
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette offre ?</AlertDialogTitle>
            <AlertDialogDescription>
              L'offre <strong>"{deleteTarget?.title}"</strong> sera définitivement supprimée. Cette action est
              irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
