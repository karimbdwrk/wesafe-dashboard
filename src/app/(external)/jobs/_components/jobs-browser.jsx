"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";

import { RefreshCw, Search, X, Zap } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

import { FilterSelect } from "@/components/filter-select";
import { JobRowMarks } from "@/components/jobs/job-candidate-actions";
import {
  CONTRACT_LABEL,
  CompanyLogo,
  isSponsored,
  isVerifiedCompany,
  JobDetail,
  jobPlace,
  jobSalary,
  relativeDate,
  VerifiedMark,
} from "@/components/jobs/job-detail";
import { spring } from "@/components/landing/motion/springs";
import { CATEGORY } from "@/constants/categories";
import { regions } from "@/constants/regions";
import { jobFiltersToQuery } from "@/lib/job-filters";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

const CONTRACTS = [
  { key: "", label: "Tous" },
  { key: "cdi", label: "CDI" },
  { key: "cdd", label: "CDD" },
];

const CATEGORY_GROUPS = [{ options: CATEGORY.map((c) => ({ value: c.id, label: c.acronym, hint: c.name })) }];
const REGION_GROUPS = [{ options: regions.map((r) => ({ value: r.nom, label: r.nom })) }];

const normalize = (s) => (s ?? "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Écran large : liste + détail côte à côte. En dessous, chaque offre ouvre sa page. */
const isWide = () => window.matchMedia("(min-width: 1024px)").matches;

/**
 * Liste des offres (/jobs). Les offres et les filtres de l'URL arrivent de la
 * page serveur : la liste filtrée est déjà dans le HTML. Changer un filtre
 * met à jour l'URL (lien partageable, rendu serveur identique) sans recharger.
 */
export function JobsBrowser({ jobs, initialFilters }) {
  const [query, setQuery] = useState(initialFilters.query);
  const [contract, setContract] = useState(initialFilters.contract);
  const [category, setCategory] = useState(initialFilters.category);
  const [region, setRegion] = useState(initialFilters.region);
  const [lastMinute, setLastMinute] = useState(initialFilters.lastMinute);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selectedId, setSelectedId] = useState(null);
  const detailRef = useRef(null);
  const mounted = useRef(false);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return jobs.filter(
      (job) =>
        (!lastMinute || job.isLastMinute) &&
        (!contract || job.contract_type === contract) &&
        (!category || job.category === category) &&
        (!region || job.region === region) &&
        (!q ||
          [job.title, job.companies?.name, job.city, job.department, job.region].some((v) => normalize(v).includes(q))),
    );
  }, [jobs, query, contract, category, region, lastMinute]);

  // Nouvelle recherche : on repart du début de la liste, et l'URL suit les filtres
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setVisible(PAGE_SIZE);
    const qs = jobFiltersToQuery({ contract, category, region, lastMinute, query });
    window.history.replaceState(null, "", qs ? `/jobs?${qs}` : "/jobs");
  }, [query, contract, category, region, lastMinute]);

  const shown = filtered.slice(0, visible);
  const selected = filtered.find((j) => j.id === selectedId) ?? filtered[0] ?? null;
  const activeFilters = [contract, category, region, lastMinute].filter(Boolean).length;

  const select = (job) => {
    setSelectedId(job.id);
    detailRef.current?.scrollTo({ top: 0 });
  };

  // Flèches haut/bas dans la liste (écran large)
  const onListKeyDown = (e) => {
    if (!selected || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    const i = shown.findIndex((j) => j.id === selected.id);
    const next = shown[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    select(next);
    document.getElementById(`job-${next.id}`)?.focus();
  };

  const resetFilters = () => {
    setLastMinute(false);
    setContract("");
    setCategory("");
    setRegion("");
    setQuery("");
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="mt-16 flex flex-col bg-background lg:h-[calc(100dvh-4rem)]">
        {/* Recherche et filtres */}
        <div className="border-border/60 border-b">
          <div className="mx-auto max-w-7xl px-6 pt-8 pb-5 md:pt-10">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
              <h1 className="font-(family-name:--font-heading) font-bold text-[2rem] text-foreground leading-tight tracking-[-0.025em] md:text-[2.5rem]">
                Offres d'emploi
              </h1>
              <p className="pb-1.5 text-[0.875rem] text-muted-foreground" aria-live="polite">
                {`${filtered.length} offre${filtered.length > 1 ? "s" : ""}`}
              </p>
            </div>

            <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center">
              <label className="relative flex-1">
                <span className="sr-only">Rechercher un poste, une entreprise ou une ville</span>
                <Search
                  className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-4 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Poste, entreprise, ville…"
                  className="h-11 w-full rounded-full border border-transparent bg-muted pr-10 pl-11 text-[0.9375rem] outline-none transition-[background-color,border-color] placeholder:text-muted-foreground focus:border-ring/40 focus:bg-background focus:ring-[3px] focus:ring-ring/20 [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Effacer la recherche"
                    className="-translate-y-1/2 absolute top-1/2 right-3 flex size-6 items-center justify-center rounded-full bg-muted-foreground/20 text-muted-foreground active:opacity-60"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </label>

              <div className="-mx-6 flex items-center gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0 lg:pb-0">
                <ContractSwitch value={contract} onChange={setContract} />
                <LastMinuteToggle value={lastMinute} onChange={setLastMinute} />
                {/* Largeur fixe sur ordinateur : choisir une région au nom long ne décale pas la barre */}
                <FilterSelect
                  label="Catégorie"
                  placeholder="Catégorie"
                  allLabel="Toutes les catégories"
                  value={category}
                  onChange={setCategory}
                  groups={CATEGORY_GROUPS}
                  className="lg:w-32"
                />
                <FilterSelect
                  label="Région"
                  placeholder="Région"
                  allLabel="Toutes les régions"
                  value={region}
                  onChange={setRegion}
                  groups={REGION_GROUPS}
                  className="lg:w-40"
                />
                {/* Toujours affiché : la barre ne bouge pas quand un filtre est posé ou retiré */}
                <button
                  type="button"
                  disabled={activeFilters === 0}
                  onClick={() => {
                    setLastMinute(false);
                    setContract("");
                    setCategory("");
                    setRegion("");
                  }}
                  aria-label="Effacer les filtres"
                  title="Effacer les filtres"
                  className="flex size-9 shrink-0 touch-manipulation items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary outline-none transition-[color,background-color,border-color,opacity,scale] duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-primary/20 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-90 active:duration-0 disabled:pointer-events-none disabled:border-border disabled:bg-transparent disabled:text-foreground disabled:opacity-40 motion-reduce:active:scale-100"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Liste + détail */}
        <div className="mx-auto flex w-full max-w-7xl flex-1 lg:min-h-0">
          <div className="flex w-full flex-col lg:w-[25rem] lg:shrink-0 lg:border-border/60 lg:border-r xl:w-[27rem]">
            <div className="flex-1 px-3 py-3 lg:overflow-y-auto">
              {filtered.length === 0 ? (
                <EmptyState hasFilters={activeFilters > 0 || query} onReset={resetFilters} />
              ) : (
                <ul className="space-y-1" onKeyDown={onListKeyDown}>
                  {shown.map((job) => (
                    <li key={job.id}>
                      <JobRow job={job} active={selected?.id === job.id} onSelect={select} />
                    </li>
                  ))}
                </ul>
              )}

              {visible < filtered.length && (
                <button
                  type="button"
                  onClick={() => setVisible((v) => v + PAGE_SIZE)}
                  className="mt-3 h-11 w-full rounded-full bg-muted font-semibold text-[0.875rem] text-foreground transition-colors hover:bg-muted/70 active:opacity-70"
                >
                  Afficher plus d'offres ({filtered.length - visible})
                </button>
              )}
            </div>
          </div>

          <div ref={detailRef} className="hidden min-w-0 flex-1 overflow-y-auto lg:block">
            {selected ? (
              <motion.div
                key={selected.id}
                // Fondu seulement quand le visiteur change d'offre : la première est visible dans le HTML
                initial={selectedId ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={spring.ui}
                className="mx-auto max-w-3xl px-10 pt-10"
              >
                <JobDetail job={selected} titleAs="h2" />
              </motion.div>
            ) : (
              <p className="flex h-full items-center justify-center text-[0.9375rem] text-muted-foreground">
                Aucune offre à afficher.
              </p>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}

/* ─── Ligne d'offre : lien vers la page (mobile), sélection dans le panneau (écran large) ─── */

function JobRow({ job, active, onSelect }) {
  const salary = jobSalary(job);
  const place = jobPlace(job);
  const meta = [CONTRACT_LABEL[job.contract_type], salary].filter(Boolean).join(" · ");

  return (
    <Link
      id={`job-${job.id}`}
      href={`/jobs/${job.id}`}
      aria-current={active ? "true" : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || !isWide()) return;
        e.preventDefault();
        onSelect(job);
      }}
      className={cn(
        "flex gap-3 rounded-2xl px-3 py-3.5 outline-none transition-[background-color,transform] duration-150 [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.99]",
        active ? "lg:bg-primary/[0.08]" : "hover:bg-muted/60",
      )}
    >
      <CompanyLogo company={job.companies} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="flex min-w-0 items-center gap-1 text-[0.8125rem] text-muted-foreground">
            <span className="truncate">{job.companies?.name ?? "Entreprise"}</span>
            {isVerifiedCompany(job.companies) && <VerifiedMark className="size-3.5" />}
          </p>
          <span className="shrink-0 text-[0.75rem] text-muted-foreground tabular-nums">
            {relativeDate(job.created_at)}
          </span>
        </div>
        <p
          className={cn(
            "mt-0.5 line-clamp-2 font-semibold text-[0.9375rem] leading-snug tracking-[-0.01em]",
            active ? "lg:text-primary" : "text-foreground",
          )}
        >
          {job.title}
        </p>
        <p className="mt-1 truncate text-[0.8125rem] text-muted-foreground">
          {[place, meta].filter(Boolean).join(" · ")}
        </p>
        {(job.isLastMinute || isSponsored(job)) && (
          <p className="mt-1.5 flex items-center gap-2 font-medium text-[0.75rem]">
            {job.isLastMinute && (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Zap className="size-3" aria-hidden="true" />
                Last Minute
              </span>
            )}
            {isSponsored(job) && <span className="text-primary">Mise en avant</span>}
          </p>
        )}
        <JobRowMarks jobId={job.id} />
      </div>
    </Link>
  );
}

/* ─── Filtres ─── */

function ContractSwitch({ value, onChange }) {
  return (
    <div
      {...{ role: "radiogroup", "aria-label": "Type de contrat" }}
      className="flex shrink-0 rounded-full bg-muted p-1"
    >
      {CONTRACTS.map((c) => {
        const active = c.key === value;
        return (
          <button
            key={c.key || "all"}
            type="button"
            {...{ role: "radio", "aria-checked": active }}
            onClick={() => onChange(c.key)}
            className={cn(
              "relative h-7 rounded-full px-3.5 font-semibold text-[0.8125rem] outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId="contract-pill"
                transition={spring.ui}
                className="absolute inset-0 rounded-full bg-background shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-foreground/15"
              />
            )}
            <span className="relative">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Missions urgentes uniquement. */
function LastMinuteToggle({ value, onChange }) {
  return (
    <button
      type="button"
      aria-pressed={value}
      onClick={() => onChange(!value)}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 font-semibold text-[0.8125rem] outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70",
        value
          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "border-border text-foreground hover:bg-muted/60",
      )}
    >
      <Zap className="size-3.5" aria-hidden="true" />
      Last Minute
    </button>
  );
}

/* ─── États ─── */

function EmptyState({ hasFilters, onReset }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        <Search className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <p className="mt-4 font-semibold text-foreground">Aucune offre ne correspond</p>
      <p className="mt-1 text-[0.875rem] text-muted-foreground">
        {hasFilters ? "Essayez d'élargir votre recherche." : "Revenez bientôt, de nouvelles offres arrivent."}
      </p>
      {hasFilters && (
        <button
          type="button"
          onClick={onReset}
          className="mt-4 h-9 rounded-full bg-muted px-4 font-semibold text-[0.8125rem] text-foreground active:opacity-70"
        >
          Tout effacer
        </button>
      )}
    </div>
  );
}
