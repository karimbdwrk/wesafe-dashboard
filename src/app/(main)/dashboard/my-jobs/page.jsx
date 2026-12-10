"use client";

import { useEffect, useRef, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import { Briefcase, CalendarDays, MapPin, Pencil, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";

import {
  DetailSection,
  EmptyState,
  ListGroup,
  PageHeader,
  Pill,
  Segmented,
  SelectableRow,
  SplitView,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CATEGORY } from "@/constants/categories";
import { logActivity } from "@/lib/supabase/activity";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";

import { JobForm } from "./_components/job-form";

const JOBS_PER_PAGE = 20;
const CONTRACT_LABEL = { cdi: "CDI", cdd: "CDD" };
const SPONSORSHIP_PRICES = {
  "1w": { amount: 9.99, label: "1 semaine" },
  "2w": { amount: 17.99, label: "2 semaines" },
  "1m": { amount: 29.99, label: "1 mois" },
};
const STATUS_CONFIG = {
  published: { label: "Publiée", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  draft: { label: "Brouillon", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  archived: { label: "Archivée", className: "bg-muted text-muted-foreground" },
};
const FILTERS = [
  { key: "all", label: "Toutes" },
  { key: "published", label: "Publiées" },
  { key: "draft", label: "Brouillons" },
  { key: "archived", label: "Archivées" },
];
const LM_PILL = "bg-amber-500/10 text-amber-700 dark:text-amber-300";
const SPONSOR_PILL = "bg-primary/10 text-primary";

function isSponsorshipActive(job) {
  if (!job.sponsorship_date) return false;
  const today = new Date().toISOString().split("T")[0];
  return job.sponsorship_date >= today;
}

function getCatLabel(id) {
  const cat = CATEGORY.find((c) => c.id === id);
  return cat ? `${cat.acronym} — ${cat.name}` : id;
}

function getCatAcronym(id) {
  return CATEGORY.find((c) => c.id === id)?.acronym ?? id;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const WORK_SCHEDULE_LABEL = {
  variable: "Horaires variables",
  daily: "Journée",
  nightly: "Nuit",
  mixed: "Mixte",
};
const WORK_TIME_LABEL = { fulltime: "Temps plein", parttime: "Temps partiel" };

function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getSalaryDisplay(job) {
  if (job.salary_type === "selon_profil") return "Selon profil";
  if (job.salary_hourly) return `${Number(job.salary_hourly).toFixed(2)} €/h`;
  if (job.salary_monthly_fixed) return `${job.salary_monthly_fixed} €/mois`;
  if (job.salary_annual_fixed) return `${job.salary_annual_fixed} €/an`;
  if (job.salary_monthly_min && job.salary_monthly_max)
    return `${job.salary_monthly_min} – ${job.salary_monthly_max} €/mois`;
  if (job.salary_annual_min && job.salary_annual_max) return `${job.salary_annual_min} – ${job.salary_annual_max} €/an`;
  if (job.salary_min && job.salary_max) return `${job.salary_min} – ${job.salary_max} €`;
  if (job.salary_amount) return `${job.salary_amount} €`;
  return null;
}

function InfoGrid({ items }) {
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3">
      {visible.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="mt-0.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function TagList({ items }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-xs">
          {item}
        </span>
      ))}
    </div>
  );
}

function BulletList({ items }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item, id) => (
        <li key={item.uuid ?? id} className="flex gap-2.5 text-sm leading-relaxed">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pastilles Last Minute / sponsoring d'une offre. */
function JobBadges({ job }) {
  return (
    <>
      {job.isLastMinute && <Pill className={LM_PILL}>Last Minute</Pill>}
      {isSponsorshipActive(job) && (
        <Pill className={SPONSOR_PILL}>Sponsorisée jusqu&apos;au {formatDate(job.sponsorship_date)}</Pill>
      )}
    </>
  );
}

function JobDetail({ job, onEdit, onToggleStatus, onDelete, onSponsor }) {
  const sponsorActive = isSponsorshipActive(job);
  const salary = getSalaryDisplay(job);
  const missions = parseList(job.missions);
  const searchedProfile = parseList(job.searched_profile);
  const diplomas = parseList(job.diplomas_required);
  const certifications = parseList(job.certifications_required);
  const drivingLicenses = parseList(job.driving_licenses);
  const languages = parseList(job.languages);

  const avantages = [
    job.packed_lunch && "Panier repas",
    job.accommodations && "Hébergement",
    job.reimbursements && "Remboursements",
    job.vacations && "Congés payés",
    job.sponsorship_date && "Parrainage",
  ].filter(Boolean);

  const qualifications = [
    ["Diplômes", diplomas],
    ["Certifications", certifications],
    ["Permis de conduire", drivingLicenses],
    ["Langues", languages],
  ].filter(([, list]) => list.length);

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
          {job.status !== "archived" && (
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

      <DetailSection title="Contrat et planning">
        <InfoGrid
          items={[
            job.work_time && ["Temps de travail", WORK_TIME_LABEL[job.work_time] ?? job.work_time],
            job.work_schedule && ["Planning", WORK_SCHEDULE_LABEL[job.work_schedule] ?? job.work_schedule],
            job.weekly_hours && ["Heures / semaine", `${job.weekly_hours} h`],
            job.daily_hours && ["Heures / jour", `${job.daily_hours} h`],
            job.start_time && ["Heure de début", job.start_time],
            job.end_time && ["Heure de fin", job.end_time],
            job.start_date && ["Début", formatDate(job.start_date)],
            job.end_date && ["Fin", formatDate(job.end_date)],
            salary && ["Rémunération", salary],
            job.cnaps_required && ["Carte CNAPS", "Requise"],
          ]}
        />
      </DetailSection>

      {job.description && (
        <DetailSection title="Description du poste">
          <p className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed">{job.description}</p>
        </DetailSection>
      )}

      {missions.length > 0 && (
        <DetailSection title="Missions">
          <BulletList items={missions} />
        </DetailSection>
      )}

      {searchedProfile.length > 0 && (
        <DetailSection title="Profil recherché">
          <BulletList items={searchedProfile} />
        </DetailSection>
      )}

      {qualifications.length > 0 && (
        <DetailSection title="Qualifications requises">
          <dl className="flex flex-col gap-3">
            {qualifications.map(([label, list]) => (
              <div key={label} className="flex flex-col gap-1.5">
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd>
                  <TagList items={list} />
                </dd>
              </div>
            ))}
          </dl>
        </DetailSection>
      )}

      {avantages.length > 0 && (
        <DetailSection title="Avantages">
          <TagList items={avantages} />
        </DetailSection>
      )}

      <p className="border-border/60 border-t px-6 py-4 text-muted-foreground text-xs">
        Créée le {formatDate(job.created_at)}
        {job.updated_at && job.updated_at !== job.created_at && ` · modifiée le ${formatDate(job.updated_at)}`}
      </p>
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
  const [subscriptionStatus, setSubscriptionStatus] = useState(null);

  const [lastMinuteCredits, setLastMinuteCredits] = useState(0);
  const [selectedJob, setSelectedJob] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const pendingJobIdRef = useRef(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [sponsoringJob, setSponsoringJob] = useState(null);
  const [sponsorDuration, setSponsorDuration] = useState(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("all");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get("new") === "true") {
      setEditingJob(null);
      setSheetOpen(true);
      router.replace("/dashboard/my-jobs");
    }
    if (searchParams.get("lastminute_success") === "true") {
      toast.success("Offre Last Minute activée !");
      router.replace("/dashboard/my-jobs");
    }
    if (searchParams.get("sponsorship_success") === "true") {
      const jobId = searchParams.get("job_id");
      if (jobId) pendingJobIdRef.current = jobId;
      toast.success("Offre sponsorisée avec succès !");
      router.replace("/dashboard/my-jobs");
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
        setSubscriptionStatus(company.subscription_status ?? "standard");
      }

      fetchJobs(user.id);
    }
    init();
  }, []);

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

  async function handleToggleStatus(job) {
    const newStatus = job.status === "published" ? "archived" : "published";
    const updated = { ...job, status: newStatus };
    const { error } = await supabase.from("jobs").update({ status: newStatus }).eq("id", job.id);
    if (error) {
      toast.error("Impossible de modifier le statut de cette offre.");
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === job.id ? updated : j)));
    if (selectedJob?.id === job.id) setSelectedJob(updated);
    logActivity(companyId, newStatus === "published" ? "job_publish" : "job_archive", {
      jobId: job.id,
      jobTitle: job.title,
    });
    toast.success(newStatus === "published" ? "Offre publiée." : "Offre archivée.");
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
    const res = await postWithAuth("/api/stripe/create-sponsorship-session", {
      companyId,
      jobId: sponsoringJob.id,
      duration: sponsorDuration,
    });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
  }

  function handleSaved(saved, isNew) {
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

  const JOB_LIMITS = { standard: 3, standard_plus: 10, premium: Infinity };
  const jobLimit = JOB_LIMITS[subscriptionStatus] ?? 3;
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const recentJobs = jobs.filter((j) => j.created_at >= thirtyDaysAgo);
  const recentJobsCount = recentJobs.length;
  const isJobLimitReached = jobLimit !== Infinity && recentJobsCount >= jobLimit;

  const daysUntilSlot = (() => {
    if (!isJobLimitReached) return null;
    const oldest = recentJobs.reduce((min, j) => (j.created_at < min ? j.created_at : min), recentJobs[0].created_at);
    const freeAt = new Date(oldest).getTime() + 30 * 24 * 60 * 60 * 1000;
    return Math.max(1, Math.ceil((freeAt - Date.now()) / (24 * 60 * 60 * 1000)));
  })();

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

  const quota =
    jobLimit === Infinity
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

      {/* Create / Edit Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl p-4">
          <SheetHeader className="pb-4">
            <SheetTitle>{editingJob ? "Modifier l'offre" : "Nouvelle offre d'emploi"}</SheetTitle>
            <SheetDescription>
              {editingJob
                ? "Modifiez les informations de cette offre."
                : "Remplissez le formulaire pour publier une nouvelle offre."}
            </SheetDescription>
          </SheetHeader>
          <JobForm
            companyId={companyId}
            initialData={editingJob}
            lastMinuteCredits={lastMinuteCredits}
            onCreditsUsed={() => setLastMinuteCredits((c) => Math.max(0, c - 1))}
            onSaved={handleSaved}
            onCancel={() => setSheetOpen(false)}
          />
        </SheetContent>
      </Sheet>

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
                <span className="text-muted-foreground text-xs tabular-nums">
                  {amount.toFixed(2).replace(".", ",")} €
                </span>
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
