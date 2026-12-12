"use client";

import { useState } from "react";

import { BadgeCheck, Building2, MapPin, Smartphone, Sparkles, Zap } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { Press } from "@/components/landing/motion/press";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getCategoryLabel } from "@/constants/categories";
import { formatSalary } from "@/constants/salary";
import { cn } from "@/lib/utils";

/*
 * Lecture d'une offre (jobs), miroir de wesafe-app/app/job.jsx :
 * mêmes libellés, mêmes sections (missions, profil, conditions).
 */

export const CONTRACT_LABEL = { cdi: "CDI", cdd: "CDD" };
const WORK_TIME_LABEL = { fulltime: "Temps plein", parttime: "Temps partiel" };
const SCHEDULE_LABEL = { daily: "Jour", nightly: "Nuit", mixed: "Mixte", variable: "Variable" };

/** Champs JSON (tableau) ou texte libre → tableau de chaînes. */
export function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      /* texte libre */
    }
    return value.trim() ? [value.trim()] : [];
  }
  return [];
}

export const isVerifiedCompany = (company) =>
  company?.subscription_status === "standard_plus" || company?.subscription_status === "premium";

export const isSponsored = (job) =>
  Boolean(job.sponsorship_date) && job.sponsorship_date >= new Date().toISOString().slice(0, 10);

export function jobSalary(job) {
  const s = formatSalary(job);
  if (s === "Non spécifié") return null;
  // Notation française : 12,50 €/h, 1 850 € – 2 100 €/mois
  return s
    .replace(/\d+(?:\.\d+)?/g, (n) =>
      Number(n).toLocaleString("fr-FR", { minimumFractionDigits: n.includes(".") ? 2 : 0, maximumFractionDigits: 2 }),
    )
    .replace(/€/g, " €")
    .replace(/\s+/g, " ")
    .replace(" - ", " – ");
}

export function jobPlace(job) {
  return [job.city, job.department !== job.city ? job.department : null].filter(Boolean).join(", ") || job.region || "";
}

const shortDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export function relativeDate(dateStr) {
  if (!dateStr) return "";
  const days = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  if (days < 7) return `Il y a ${days} jours`;
  return new Date(dateStr).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/* ─── Logo ─── */

export function CompanyLogo({ company, size = "md" }) {
  const box = size === "lg" ? "size-16 rounded-[18px]" : "size-11 rounded-xl";
  if (company?.logo_url) {
    return (
      // biome-ignore lint/performance/noImgElement: logo du bucket public, dimensions variables
      <img
        src={company.logo_url}
        alt=""
        loading="lazy"
        className={cn(box, "shrink-0 border border-border/60 bg-white object-cover")}
      />
    );
  }
  return (
    <div className={cn(box, "flex shrink-0 items-center justify-center bg-muted")}>
      <Building2 className={size === "lg" ? "size-6 text-muted-foreground" : "size-5 text-muted-foreground"} />
    </div>
  );
}

export function VerifiedMark({ className }) {
  return (
    <BadgeCheck className={cn("size-4 shrink-0 text-primary", className)} aria-label="Entreprise vérifiée">
      <title>Entreprise vérifiée</title>
    </BadgeCheck>
  );
}

/* ─── Détail ─── */

export function JobDetail({ job, className }) {
  const [applyOpen, setApplyOpen] = useState(false);
  const company = job.companies;
  const salary = jobSalary(job);

  const facts = [
    { label: "Contrat", value: CONTRACT_LABEL[job.contract_type] ?? job.contract_type },
    { label: "Temps", value: WORK_TIME_LABEL[job.work_time] ?? job.work_time },
    { label: "Salaire", value: salary ?? "Non précisé" },
    { label: "Horaires", value: SCHEDULE_LABEL[job.work_schedule] ?? job.work_schedule },
  ].filter((f) => f.value);

  const missions = parseList(job.missions);
  const profile = parseList(job.searched_profile);
  const requirements = [
    { title: "Diplômes", items: parseList(job.diplomas_required) },
    { title: "Certifications", items: parseList(job.certifications_required) },
    { title: "Permis", items: parseList(job.driving_licenses) },
    { title: "Langues", items: parseList(job.languages) },
  ].filter((g) => g.items.length > 0);

  const vacations = job.date_mode === "vacations" ? parseList(job.vacations) : [];
  const dates = job.start_date_asap
    ? "Dès que possible"
    : [job.start_date && shortDate(job.start_date), job.end_date && shortDate(job.end_date)]
        .filter(Boolean)
        .join(" → ");
  const hours = [job.start_time?.slice(0, 5), job.end_time?.slice(0, 5)].filter(Boolean).join(" – ");
  const advantages = [
    job.packed_lunch && "Panier repas",
    job.accommodations && "Hébergement",
    ...parseList(job.reimbursements),
  ].filter(Boolean);

  const conditions = [
    vacations.length > 0
      ? {
          label: "Vacations",
          values: vacations.map(
            (v) => `${shortDate(v.date)}${v.start_time && v.end_time ? ` · ${v.start_time} – ${v.end_time}` : ""}`,
          ),
        }
      : dates
        ? { label: "Dates", values: [dates] }
        : null,
    hours ? { label: "Heures", values: [hours] } : null,
    advantages.length ? { label: "Avantages", values: advantages } : null,
  ].filter(Boolean);

  return (
    <article className={cn("flex flex-col", className)}>
      <header>
        <div className="flex items-center gap-4">
          <CompanyLogo company={company} size="lg" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-medium text-[0.9375rem] text-muted-foreground">
              <span className="truncate">{company?.name ?? "Entreprise"}</span>
              {isVerifiedCompany(company) && <VerifiedMark />}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[0.875rem] text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              {jobPlace(job) || "Lieu non précisé"}
            </p>
          </div>
        </div>

        <h1 className="mt-5 text-balance font-(family-name:--font-heading) font-bold text-[1.75rem] text-foreground leading-[1.15] tracking-[-0.02em] md:text-[2rem]">
          {job.title}
        </h1>

        {(job.isLastMinute || isSponsored(job) || job.category) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {job.isLastMinute && (
              <Chip tone="primary">
                <Zap className="size-3" aria-hidden="true" /> Last Minute
              </Chip>
            )}
            {isSponsored(job) && (
              <Chip tone="primary">
                <Sparkles className="size-3" aria-hidden="true" /> Mise en avant
              </Chip>
            )}
            {job.category && <Chip>{getCategoryLabel(job.category)}</Chip>}
          </div>
        )}
      </header>

      {facts.length > 0 && (
        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-border/70 bg-border/70 sm:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="bg-card px-4 py-3.5">
              <dt className="text-[0.75rem] text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-8 space-y-9">
        <Section title="Description">
          {job.description?.trim() ? (
            <p className="whitespace-pre-line text-[0.9375rem] text-foreground/90 leading-relaxed">
              {job.description.trim()}
            </p>
          ) : (
            <p className="text-[0.9375rem] text-muted-foreground">Aucune description.</p>
          )}
        </Section>

        {missions.length > 0 && (
          <Section title="Missions">
            <BulletList items={missions} />
          </Section>
        )}

        {(profile.length > 0 || requirements.length > 0) && (
          <Section title="Profil recherché">
            {profile.length > 0 && <BulletList items={profile} />}
            {requirements.map((g) => (
              <div key={g.title} className="mt-4">
                <p className="mb-2 text-[0.8125rem] text-muted-foreground">{g.title}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.items.map((item) => (
                    <Chip key={item}>{item}</Chip>
                  ))}
                </div>
              </div>
            ))}
          </Section>
        )}

        {conditions.length > 0 && (
          <Section title="Conditions">
            <dl className="divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/70 bg-card">
              {conditions.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-6 px-4 py-3.5">
                  <dt className="text-[0.9375rem] text-muted-foreground">{row.label}</dt>
                  <dd className="text-right font-medium text-[0.9375rem] text-foreground">
                    {row.values.map((v) => (
                      <p key={v}>{v}</p>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
      </div>

      {/* Action : barre translucide accrochée en bas de la zone de lecture, le texte défile dessous */}
      <div className="material-chrome sticky bottom-0 z-10 mt-10 -mx-6 flex items-center justify-between gap-4 border-border/60 border-t px-6 py-3 lg:-mx-10 lg:px-10">
        <p className="text-[0.8125rem] text-muted-foreground">Publiée {relativeDate(job.created_at).toLowerCase()}</p>
        <Press>
          <button
            type="button"
            onClick={() => setApplyOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-[0.9375rem] text-primary-foreground tracking-[-0.01em] shadow-[0_6px_20px_-6px_var(--brand-glow)] outline-none transition-[filter] hover:brightness-110 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Postuler
          </button>
        </Press>
      </div>

      <ApplyDialog open={applyOpen} onOpenChange={setApplyOpen} />
    </article>
  );
}

export function ApplyDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-[28px] p-7 text-center">
        <DialogHeader className="items-center gap-3">
          <div className="flex size-14 items-center justify-center rounded-[18px] bg-primary/10">
            <Smartphone className="size-7 text-primary" aria-hidden="true" />
          </div>
          <DialogTitle className="text-center text-[1.25rem] tracking-[-0.01em]">
            Postulez depuis l'application
          </DialogTitle>
          <DialogDescription className="text-center leading-relaxed">
            Candidature en un geste, suivi en temps réel et signature du contrat : tout se passe dans l'app WeSafe,
            gratuite sur iPhone et Android.
          </DialogDescription>
        </DialogHeader>
        <AppStoreBadges height={40} className="mt-2 justify-center" />
      </DialogContent>
    </Dialog>
  );
}

/* ─── Briques ─── */

function Section({ title, children }) {
  return (
    <section>
      <h2 className="mb-3 font-semibold text-[1.0625rem] text-foreground tracking-[-0.01em]">{title}</h2>
      {children}
    </section>
  );
}

function BulletList({ items }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[0.9375rem] text-foreground/90 leading-relaxed">
          <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

export function Chip({ children, tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-[0.75rem]",
        tone === "primary" ? "bg-primary/10 text-primary" : "bg-muted text-foreground/80",
      )}
    >
      {children}
    </span>
  );
}
