"use client";

import { useEffect, useMemo, useState } from "react";

import { ArrowUpRight, ChevronRight, FileSignature, MapPin, Pencil } from "lucide-react";
import { toast } from "sonner";

import {
  CONTRACT_LABEL,
  formatDate,
  getCatAcronym,
  getCatLabel,
  isSponsorshipActive,
  STATUS_CONFIG as JOB_STATUS,
  JobBadges,
  JobDetailSections,
} from "@/app/(main)/dashboard/_components/job-details";
import {
  DetailSection,
  ListGroup,
  PageHeader,
  PageSkeleton,
  Pill,
  SearchField,
  Segmented,
  SelectableRow,
  SplitView,
  Stat,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { ReviewContent, ReviewField, reviewInputClass } from "@/app/(main)/dashboard/users/_components/review-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { ActivityChart } from "./activity-chart";

/**
 * Back-office des offres d'emploi et des candidatures : chiffres clés,
 * activité mensuelle, puis liste + détail (comme la page Utilisateurs).
 * Super admin uniquement (garde dans page.jsx) ; la RLS fait foi.
 */

const PAGE_SIZE = 50;
const DAY = 864e5;

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
const fullName = (p) => [p?.firstname, p?.lastname].filter(Boolean).join(" ") || "Candidat";
const since = (iso, days) => iso && Date.now() - new Date(iso).getTime() <= days * DAY;

// Candidatures : mêmes libellés que l'espace entreprise
const APP_STATUS = {
  applied: { label: "À examiner", className: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  selected: { label: "Sélectionné", className: "bg-primary/10 text-primary" },
  contract_sent: { label: "Contrat envoyé", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  contract_signed_candidate: {
    label: "Signé par le candidat",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  contract_signed_pro: {
    label: "Contrat finalisé",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  confirmed: { label: "Mission confirmée", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  rejected: { label: "Refusée", className: "bg-red-500/10 text-red-700 dark:text-red-300" },
};
const SIGNED = ["contract_signed_pro", "confirmed"];

const JOB_FILTERS = [
  { key: "all", label: "Toutes", test: () => true },
  { key: "published", label: "Publiées", test: (j) => j.status === "published" },
  { key: "draft", label: "Brouillons", test: (j) => j.status === "draft" },
  { key: "archived", label: "Archivées", test: (j) => j.status === "archived" },
  {
    key: "boosted",
    label: "Mises en avant",
    test: (j) => j.status === "published" && (j.isLastMinute || isSponsorshipActive(j)),
  },
];

const APP_FILTERS = [
  { key: "all", label: "Toutes", test: () => true },
  { key: "open", label: "En cours", test: (a) => ["applied", "selected"].includes(a.current_status) },
  {
    key: "contract",
    label: "Contrats",
    test: (a) => ["contract_sent", "contract_signed_candidate", ...SIGNED].includes(a.current_status),
  },
  { key: "rejected", label: "Refusées", test: (a) => a.current_status === "rejected" },
];

// ─── Briques ─────────────────────────────────────────────────────────────────

function Avatar({ url, name, square, className }) {
  const [failed, setFailed] = useState(null);
  const letters = (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  const shape = square ? "rounded-[22%]" : "rounded-full";
  if (url && failed !== url) {
    return (
      // biome-ignore lint/performance/noImgElement: image Supabase Storage
      <img
        src={url}
        alt=""
        onError={() => setFailed(url)}
        className={cn("size-9 shrink-0 bg-white object-cover", shape, square && "border border-border/60", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center bg-primary/10 font-semibold text-primary text-xs",
        shape,
        className,
      )}
    >
      {letters}
    </span>
  );
}

/** Ligne cliquable d'une liste groupée (lien vers un autre élément). */
function LinkRow({ leading, title, subtitle, trailing, onClick, href }) {
  const cls =
    "flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors duration-200 hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted active:duration-0";
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-sm">{title}</span>
        {subtitle && <span className="block truncate text-muted-foreground text-xs">{subtitle}</span>}
      </span>
      {trailing}
      {href ? (
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
      ) : (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
      )}
    </>
  );
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
          {body}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {body}
        </button>
      )}
    </li>
  );
}

function jobPlace(job) {
  return job.city ? `${job.city}${job.department_code ? ` (${job.department_code})` : ""}` : null;
}

// ─── Détail d'une offre ──────────────────────────────────────────────────────

function JobDetail({ job, applications, onStatusChange, onRename, onOpenApplication }) {
  const [renaming, setRenaming] = useState(false);
  const access = useAdminAccess();
  const [title, setTitle] = useState(job.title ?? "");
  const company = job.companies;
  const place = jobPlace(job);

  return (
    <article className="flex flex-col">
      <header className="flex flex-col gap-3 px-6 pt-6 pb-5 max-lg:pr-14">
        <div className="flex items-center gap-2.5">
          <Avatar url={company?.logo_url} name={company?.name} square className="size-7" />
          <span className="truncate font-medium text-muted-foreground text-sm">{company?.name || "Entreprise"}</span>
        </div>
        <h2 className="font-semibold text-[1.375rem] leading-tight tracking-[-0.02em]">{job.title || "Sans titre"}</h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
          {job.category && <span>{getCatLabel(job.category)}</span>}
          {job.contract_type && <span>{CONTRACT_LABEL[job.contract_type] ?? job.contract_type.toUpperCase()}</span>}
          {place && (
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden="true" />
              {place}
            </span>
          )}
        </p>
        {(job.isLastMinute || isSponsorshipActive(job)) && (
          <div className="flex flex-wrap gap-1.5">
            <JobBadges job={job} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {can(access, "jobs", "validate") ? (
            <Segmented
              label="Statut de l'offre"
              value={job.status}
              onChange={(s) => s !== job.status && onStatusChange(job, s)}
              options={[
                { key: "draft", label: "Brouillon" },
                { key: "published", label: "Publiée" },
                { key: "archived", label: "Archivée" },
              ]}
            />
          ) : (
            <Pill className="bg-muted text-muted-foreground">
              {{ draft: "Brouillon", published: "Publiée", archived: "Archivée" }[job.status] ?? job.status}
            </Pill>
          )}
          {can(access, "jobs", "update") && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setTitle(job.title ?? "");
                setRenaming(true);
              }}
            >
              <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
              Renommer
            </Button>
          )}
          {job.status === "published" && (
            <Button size="sm" variant="ghost" className="rounded-full" asChild>
              <a href={`/jobs/${job.id}`} target="_blank" rel="noopener noreferrer">
                Voir l&apos;annonce
                <ArrowUpRight className="ml-1 size-3.5" aria-hidden="true" />
              </a>
            </Button>
          )}
        </div>
      </header>

      <DetailSection title={`Candidatures (${applications.length})`}>
        {applications.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucune candidature pour le moment.</p>
        ) : (
          <ListGroup>
            {applications.map((a) => (
              <LinkRow
                key={a.id}
                onClick={() => onOpenApplication(a.id)}
                leading={<Avatar url={a.profiles?.avatar_url} name={fullName(a.profiles)} className="size-8" />}
                title={fullName(a.profiles)}
                subtitle={`Postulé le ${formatDate(a.created_at)}`}
                trailing={<StatusPill map={APP_STATUS} status={a.current_status} />}
              />
            ))}
          </ListGroup>
        )}
      </DetailSection>

      <JobDetailSections job={job} />

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <ReviewContent
          module="jobs"
          right="update"
          icon={Pencil}
          title="Renommer l'offre"
          subtitle={company?.name}
          canSave={!!title.trim() && title.trim() !== job.title}
          onSave={async () => {
            if (await onRename(job, title.trim())) setRenaming(false);
          }}
        >
          <ReviewField label="Titre de l'offre" htmlFor="job-title">
            <input
              id="job-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={reviewInputClass}
              autoComplete="off"
            />
          </ReviewField>
        </ReviewContent>
      </Dialog>
    </article>
  );
}

// ─── Détail d'une candidature ────────────────────────────────────────────────

function ApplicationDetail({ application: a, job, onOpenJob }) {
  const [events, setEvents] = useState(null);
  const [contract, setContract] = useState(null);

  useEffect(() => {
    setContract(null);
    supabase
      .from("contracts")
      .select("id, isSigned, isProSigned, generated_at")
      .eq("apply_id", a.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setContract(data ?? null));
  }, [a.id]);

  useEffect(() => {
    supabase
      .from("application_status_events")
      .select("id, status, created_at, updated_by")
      .eq("application_id", a.id)
      .order("created_at", { ascending: true })
      .then(({ data }) => setEvents(data ?? []));
  }, [a.id]);

  const name = fullName(a.profiles);
  const company = a.companies ?? job?.companies;

  return (
    <article className="flex flex-col">
      <header className="flex items-center gap-4 px-6 pt-6 pb-5 max-lg:pr-14">
        <Avatar url={a.profiles?.avatar_url} name={name} className="size-14 text-base" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-[1.375rem] leading-tight tracking-[-0.02em]">{name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
            <StatusPill map={APP_STATUS} status={a.current_status} />
            Postulé le {formatDate(a.created_at)}
          </p>
        </div>
      </header>

      <DetailSection title="Offre">
        <ListGroup>
          <LinkRow
            onClick={() => onOpenJob(a.job_id)}
            leading={<Avatar url={company?.logo_url} name={company?.name} square className="size-8" />}
            title={job?.title ?? a.jobs?.title ?? "Offre supprimée"}
            subtitle={[company?.name, job && jobPlace(job)].filter(Boolean).join(" · ")}
            trailing={job && <StatusPill map={JOB_STATUS} status={job.status} />}
          />
          {a.candidate_id && (
            <LinkRow
              href={`/profile/${a.candidate_id}`}
              leading={<Avatar url={a.profiles?.avatar_url} name={name} className="size-8" />}
              title="Profil public du candidat"
              subtitle={name}
            />
          )}
          {contract && (
            <LinkRow
              href={`/contracts/${contract.id}`}
              leading={
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileSignature className="size-4" aria-hidden="true" />
                </span>
              }
              title="Contrat de travail"
              subtitle={
                contract.isSigned && contract.isProSigned
                  ? "Signé par les deux parties"
                  : contract.isSigned
                    ? "Signé par le candidat, en attente de l'entreprise"
                    : "En attente de la signature du candidat"
              }
            />
          )}
        </ListGroup>
      </DetailSection>

      <DetailSection title="Suivi">
        {events === null ? (
          <div className="h-16 animate-pulse rounded-2xl bg-muted" />
        ) : (
          <ol className="flex flex-col">
            {[
              { id: "created", status: "applied", created_at: a.created_at },
              ...events.filter((e) => e.status !== "applied"),
            ].map((e, i, all) => (
              <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                {i < all.length - 1 && (
                  <span className="absolute top-3 bottom-0 left-[5px] w-px bg-border" aria-hidden="true" />
                )}
                <span
                  className={cn(
                    "relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-background",
                    i === all.length - 1 ? "bg-primary" : "bg-muted-foreground/40",
                  )}
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                  <span className="font-medium text-sm">{APP_STATUS[e.status]?.label ?? e.status}</span>
                  <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                    {new Date(e.created_at).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </DetailSection>
    </article>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function JobsAdmin() {
  const [jobs, setJobs] = useState(null);
  const [applications, setApplications] = useState(null);
  const [tab, setTab] = useState("jobs");
  const [filter, setFilter] = useState({ jobs: "all", applications: "all" });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState({ jobs: null, applications: null });
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from("jobs").select("*, companies(name, logo_url)").order("created_at", { ascending: false }),
      supabase
        .from("applications")
        .select(
          "id, created_at, current_status, job_id, candidate_id, company_id, jobs(title, isLastMinute), companies!company_id(name, logo_url), profiles!candidate_id(firstname, lastname, avatar_url)",
        )
        .order("created_at", { ascending: false }),
    ]).then(([j, a]) => {
      if (j.error) toast.error(`Offres : ${j.error.message}`);
      if (a.error) toast.error(`Candidatures : ${a.error.message}`);
      setJobs(j.data ?? []);
      setApplications(a.data ?? []);
    });
  }, []);

  const appsByJob = useMemo(() => {
    const map = new Map();
    for (const a of applications ?? []) {
      if (!map.has(a.job_id)) map.set(a.job_id, []);
      map.get(a.job_id).push(a);
    }
    return map;
  }, [applications]);
  const jobsById = useMemo(() => new Map((jobs ?? []).map((j) => [j.id, j])), [jobs]);

  const stats = useMemo(() => {
    if (!jobs || !applications) return null;
    const published = jobs.filter((j) => j.status === "published");
    const signed = applications.filter((a) => SIGNED.includes(a.current_status)).length;
    const lastMinute = published.filter((j) => j.isLastMinute).length;
    const sponsored = published.filter((j) => isSponsorshipActive(j)).length;
    return {
      published: published.length,
      newJobs: jobs.filter((j) => since(j.created_at, 30)).length,
      applications: applications.length,
      newApps: applications.filter((a) => since(a.created_at, 30)).length,
      signed,
      rate: applications.length ? Math.round((signed / applications.length) * 100) : 0,
      boosted: published.filter((j) => j.isLastMinute || isSponsorshipActive(j)).length,
      lastMinute,
      sponsored,
    };
  }, [jobs, applications]);

  if (!jobs || !applications) return <PageSkeleton />;

  const isJobs = tab === "jobs";
  const filters = isJobs ? JOB_FILTERS : APP_FILTERS;
  const source = isJobs ? jobs : applications;
  const counts = Object.fromEntries(filters.map((f) => [f.key, source.filter(f.test).length]));
  const activeFilter = filters.find((f) => f.key === filter[tab]) ?? filters[0];
  const query = search.trim().toLowerCase();
  const visible = source.filter(activeFilter.test).filter((r) => {
    if (!query) return true;
    const fields = isJobs
      ? [r.title, r.companies?.name, r.city, r.department_code, getCatAcronym(r.category)]
      : [
          r.profiles?.firstname,
          r.profiles?.lastname,
          fullName(r.profiles),
          jobsById.get(r.job_id)?.title ?? r.jobs?.title,
          r.companies?.name,
        ];
    return fields.some((v) => v?.toString().toLowerCase().includes(query));
  });

  const selectedId = selected[tab];
  const current = visible.find((r) => r.id === selectedId) ?? (selectedId ? null : visible[0]) ?? null;

  const select = (id) => {
    setSelected((s) => ({ ...s, [tab]: id }));
    setMobileOpen(true);
  };
  /** Ouvre un élément de l'autre onglet (offre ↔ candidature), filtres levés. */
  const jumpTo = (nextTab, id) => {
    setTab(nextTab);
    setFilter((f) => ({ ...f, [nextTab]: "all" }));
    setSearch("");
    setLimit(PAGE_SIZE);
    setSelected((s) => ({ ...s, [nextTab]: id }));
    setMobileOpen(true);
  };

  async function changeStatus(job, status, { silent } = {}) {
    const previous = job.status;
    setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, status } : j)));
    const { error } = await supabase.from("jobs").update({ status }).eq("id", job.id);
    if (error) {
      setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, status: previous } : j)));
      toast.error(`Statut non modifié : ${error.message}`);
      return;
    }
    if (silent) return;
    toast.success(`« ${job.title} » : ${JOB_STATUS[status]?.label.toLowerCase() ?? status}`, {
      action: { label: "Annuler", onClick: () => changeStatus(job, previous, { silent: true }) },
    });
  }

  async function rename(job, title) {
    const { error } = await supabase.from("jobs").update({ title }).eq("id", job.id);
    if (error) {
      toast.error(`Titre non modifié : ${error.message}`);
      return false;
    }
    setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, title } : j)));
    toast.success("Titre mis à jour");
    return true;
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Offres d'emploi"
        description={`${plural(jobs.length, "offre")} déposées par les entreprises et ${plural(applications.length, "candidature")}.`}
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Chiffres clés">
        <Stat
          label="Offres publiées"
          value={stats.published.toLocaleString("fr-FR")}
          detail={`${plural(stats.newJobs, "nouvelle offre", "nouvelles offres")} en 30 jours`}
        />
        <Stat
          label="Candidatures"
          value={stats.applications.toLocaleString("fr-FR")}
          detail={`${plural(stats.newApps, "reçue", "reçues")} en 30 jours`}
        />
        <Stat
          label="Contrats finalisés"
          value={stats.signed.toLocaleString("fr-FR")}
          detail={`${stats.rate} % des candidatures`}
        />
        <Stat
          label="Mises en avant"
          value={stats.boosted.toLocaleString("fr-FR")}
          detail={`${stats.lastMinute} Last Minute · ${plural(stats.sponsored, "sponsorisée", "sponsorisées")}`}
        />
      </section>

      <ActivityChart jobs={jobs} applications={applications} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <Segmented
            label="Affichage"
            value={tab}
            onChange={(t) => {
              setTab(t);
              setLimit(PAGE_SIZE);
            }}
            options={[
              { key: "jobs", label: "Offres", count: jobs.length },
              { key: "applications", label: "Candidatures", count: applications.length },
            ]}
          />
          <Segmented
            label="Filtrer"
            value={activeFilter.key}
            onChange={(k) => {
              setFilter((f) => ({ ...f, [tab]: k }));
              setLimit(PAGE_SIZE);
            }}
            options={filters.map((f) => ({
              key: f.key,
              label: f.label,
              count: f.key === "all" ? null : counts[f.key],
            }))}
          />
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setLimit(PAGE_SIZE);
            }}
            placeholder={isJobs ? "Titre, entreprise ou ville" : "Candidat, offre ou entreprise"}
            className="xl:ml-auto xl:w-72"
          />
        </div>

        <div className="flex min-h-0 flex-col lg:h-[calc(100dvh-12rem)] lg:min-h-[32rem]">
          <SplitView
            detailLabel={isJobs ? "Offre" : "Candidature"}
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            empty={
              <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
                {isJobs ? "Sélectionnez une offre." : "Sélectionnez une candidature."}
              </div>
            }
            detail={
              current &&
              (isJobs ? (
                <JobDetail
                  key={current.id}
                  job={current}
                  applications={appsByJob.get(current.id) ?? []}
                  onStatusChange={changeStatus}
                  onRename={rename}
                  onOpenApplication={(id) => jumpTo("applications", id)}
                />
              ) : (
                <ApplicationDetail
                  key={current.id}
                  application={current}
                  job={jobsById.get(current.job_id)}
                  onOpenJob={(id) => jumpTo("jobs", id)}
                />
              ))
            }
            list={
              visible.length === 0 ? (
                <p className="py-10 text-center text-muted-foreground text-sm">
                  {query ? "Aucun résultat pour cette recherche." : isJobs ? "Aucune offre." : "Aucune candidature."}
                </p>
              ) : (
                <>
                  <ListGroup>
                    {visible
                      .slice(0, limit)
                      .map((r) =>
                        isJobs ? (
                          <SelectableRow
                            key={r.id}
                            selected={current?.id === r.id}
                            onSelect={() => select(r.id)}
                            leading={
                              <Avatar url={r.companies?.logo_url} name={r.companies?.name} square className="mt-0.5" />
                            }
                            title={r.title || "Sans titre"}
                            trailing={<StatusPill map={JOB_STATUS} status={r.status} />}
                            subtitle={[r.companies?.name, jobPlace(r)].filter(Boolean).join(" · ")}
                            badges={(r.isLastMinute || isSponsorshipActive(r)) && <JobBadges job={r} />}
                            meta={`${plural(appsByJob.get(r.id)?.length ?? 0, "candidature")} · créée le ${formatDate(r.created_at)}`}
                          />
                        ) : (
                          <SelectableRow
                            key={r.id}
                            selected={current?.id === r.id}
                            onSelect={() => select(r.id)}
                            leading={
                              <Avatar url={r.profiles?.avatar_url} name={fullName(r.profiles)} className="mt-0.5" />
                            }
                            title={fullName(r.profiles)}
                            trailing={<StatusPill map={APP_STATUS} status={r.current_status} />}
                            subtitle={jobsById.get(r.job_id)?.title ?? r.jobs?.title ?? "Offre supprimée"}
                            badges={
                              r.jobs?.isLastMinute && (
                                <Pill className="bg-amber-500/10 text-amber-700 dark:text-amber-300">Last Minute</Pill>
                              )
                            }
                            meta={[r.companies?.name, `le ${formatDate(r.created_at)}`].filter(Boolean).join(" · ")}
                          />
                        ),
                      )}
                  </ListGroup>
                  {visible.length > limit && (
                    <Button
                      variant="ghost"
                      className="rounded-full text-muted-foreground"
                      onClick={() => setLimit((l) => l + PAGE_SIZE)}
                    >
                      Afficher {Math.min(PAGE_SIZE, visible.length - limit)} de plus ({visible.length - limit} restants)
                    </Button>
                  )}
                </>
              )
            }
          />
        </div>
      </section>
    </div>
  );
}
