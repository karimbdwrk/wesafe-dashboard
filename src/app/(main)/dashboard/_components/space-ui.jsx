"use client";

import { useEffect, useId, useState } from "react";

import Link from "next/link";

import { ArrowLeft, Ban, Check, ChevronRight, CircleCheck, Clock, FileText, Search, XCircle } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/*
 * Briques visuelles des espaces centre de formation et entreprise.
 * Principes : une seule surface par groupe (liste groupée façon réglages iOS),
 * typographie qui porte la hiérarchie, retour immédiat à l'appui, et seulement
 * des springs critiques (aucun rebond) pour le peu de mouvement qu'il y a.
 */

const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 };

// ─── Page ──────────────────────────────────────────────────────────────────

/** En-tête de page : retour, titre, sous-titre et actions alignées à droite. */
export function PageHeader({ title, description, actions, back, meta, leading }) {
  return (
    <header className="flex flex-col gap-3">
      {back && (
        <Link
          href={back.href}
          className="-ml-1 inline-flex w-fit items-center gap-1 rounded-md px-1 text-muted-foreground text-sm transition-colors hover:text-foreground active:opacity-60"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 max-w-2xl items-center gap-4">
          {leading}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em]">{title}</h1>
              {meta}
            </div>
            {description && <p className="mt-1.5 text-muted-foreground text-sm leading-relaxed">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** Surface : un bloc de contenu, avec un en-tête optionnel. */
export function Surface({ title, description, action, children, className, bodyClassName, id }) {
  return (
    <section
      id={id}
      className={cn("scroll-mt-20 rounded-2xl border border-border/60 bg-card shadow-xs", className)}
      aria-label={typeof title === "string" ? title : undefined}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            {title && <h2 className="font-semibold text-[1.0625rem] tracking-[-0.01em]">{title}</h2>}
            {description && <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn("p-5", title && "pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Titre de section posé sur le fond (au-dessus d'une liste groupée). */
export function SectionTitle({ children, action }) {
  return (
    <div className="flex items-end justify-between gap-3 px-1">
      <h2 className="font-semibold text-[1.0625rem] tracking-[-0.01em]">{children}</h2>
      {action}
    </div>
  );
}

// ─── Listes groupées ───────────────────────────────────────────────────────

/** Pastille aux initiales d'une personne (2 lettres max). */
export function InitialsAvatar({ name }) {
  const letters = (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  return (
    <span
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary text-sm"
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}

/** Liste groupée : une seule surface, séparateurs fins alignés sur le texte. */
export function ListGroup({ children, className }) {
  return (
    <ul
      className={cn(
        "overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs",
        "[&>li+li]:border-border/60 [&>li+li]:border-t",
        className,
      )}
    >
      {children}
    </ul>
  );
}

const ROW =
  "flex w-full items-center gap-3.5 px-4 py-3.5 text-left outline-none focus-visible:bg-muted/70 [-webkit-tap-highlight-color:transparent]";

/**
 * Ligne de liste. `href` → lien avec chevron ; sinon contenu statique.
 * Le surlignage apparaît dès l'appui (active), sans attendre le relâchement.
 */
export function ListRow({ href, icon: Icon, iconTone, title, subtitle, trailing, children, locked, className, id }) {
  const body = (
    <>
      {Icon && (
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-[10px]",
            iconTone ?? "bg-primary/10 text-primary",
          )}
        >
          <Icon className="size-[1.125rem]" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-[0.9375rem] tracking-[-0.005em]">{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-muted-foreground text-sm">{subtitle}</span>}
        {children}
      </span>
      {trailing}
      {href && !locked && <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />}
    </>
  );

  return (
    <li id={id} className={id ? "scroll-mt-24" : undefined}>
      {href && !locked ? (
        <Link
          href={href}
          className={cn(
            ROW,
            "transition-colors duration-200 hover:bg-muted/50 active:bg-muted active:duration-0",
            className,
          )}
        >
          {body}
        </Link>
      ) : (
        <div
          className={cn(ROW, locked && "cursor-not-allowed opacity-55", className)}
          aria-disabled={locked || undefined}
        >
          {body}
        </div>
      )}
    </li>
  );
}

// ─── Statuts ───────────────────────────────────────────────────────────────

/** Pastille de statut à partir d'une table { statut: { label, className } }. */
export function StatusPill({ map, status, className }) {
  const entry = map?.[status] ?? { label: status, className: "bg-muted text-muted-foreground" };
  return <Pill className={cn(entry.className, className)}>{entry.label}</Pill>;
}

export function Pill({ children, className }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium text-xs",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
      {children}
    </span>
  );
}

// ─── Contrôle segmenté ─────────────────────────────────────────────────────

/**
 * Filtres façon contrôle segmenté : l'indicateur glisse d'un segment à l'autre
 * par spring (interruptible : un nouveau clic repart de la position affichée).
 */
export function Segmented({ value, onChange, options, label }) {
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <div
        role="tablist"
        aria-label={label}
        className="inline-flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-muted p-1"
      >
        {options.map((o) => {
          const active = o.key === value;
          return (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(o.key)}
              className={cn(
                "relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 [-webkit-tap-highlight-color:transparent]",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground active:opacity-60",
              )}
            >
              {active && (
                <motion.span
                  layoutId={`segmented-${id}`}
                  transition={SPRING}
                  className="absolute inset-0 rounded-full bg-background shadow-sm ring-1 ring-black/5 dark:bg-accent dark:ring-white/10"
                  aria-hidden="true"
                />
              )}
              <span className="relative">{o.label}</span>
              {o.count != null && (
                <span
                  className={cn(
                    "relative min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums",
                    active ? "bg-primary/10 text-primary" : "bg-foreground/5",
                  )}
                >
                  {o.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}

// ─── États ─────────────────────────────────────────────────────────────────

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border/70 border-dashed px-6 py-12 text-center">
      {Icon && (
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted">
          <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
        </span>
      )}
      <div className="max-w-sm">
        <p className="font-semibold">{title}</p>
        {description && <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Chiffre clé : valeur, libellé, détail ; `href` le rend cliquable. */
export function Stat({ label, value, detail, href, tone }) {
  const body = (
    <>
      <span className="text-muted-foreground text-sm">{label}</span>
      <span
        className={cn(
          "font-semibold text-[1.75rem] tabular-nums leading-none tracking-[-0.02em]",
          tone === "warning" && "text-amber-600 dark:text-amber-400",
        )}
      >
        {value}
      </span>
      {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
    </>
  );
  const cls = "flex flex-col gap-2 rounded-2xl border border-border/60 bg-card p-4 shadow-xs";
  return href ? (
    <Link
      href={href}
      className={cn(cls, "transition-colors duration-200 hover:bg-muted/40 active:bg-muted active:duration-0")}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Barre de remplissage (places, quotas) ; la valeur est lue par les lecteurs d'écran. */
export function Meter({ value, max, label, className, goal = false }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  // Quota : plein = alerte (ambre). Objectif (goal) : plein = atteint (vert).
  const fill = pct >= 100 ? (goal ? "bg-emerald-500" : "bg-amber-500") : "bg-primary";
  return (
    <span className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <span className="sr-only">{`${label} : ${value} sur ${max}`}</span>
      <span className={cn("block h-full rounded-full", fill)} style={{ width: `${pct}%` }} aria-hidden="true" />
    </span>
  );
}

// ─── Bandeau d'état du centre ──────────────────────────────────────────────

const TONES = {
  success: {
    icon: CircleCheck,
    className: "bg-green-500/8 text-green-900 ring-green-600/15 dark:text-green-200 dark:ring-green-400/20",
    iconClass: "text-green-600 dark:text-green-400",
  },
  warning: {
    icon: Clock,
    className: "bg-amber-500/8 text-amber-950 ring-amber-600/20 dark:text-amber-100 dark:ring-amber-400/20",
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  danger: {
    icon: XCircle,
    className: "bg-red-500/8 text-red-950 ring-red-600/15 dark:text-red-100 dark:ring-red-400/20",
    iconClass: "text-red-600 dark:text-red-400",
  },
  muted: { icon: Ban, className: "bg-muted text-foreground ring-border", iconClass: "text-muted-foreground" },
  info: { icon: FileText, className: "bg-primary/6 text-foreground ring-primary/20", iconClass: "text-primary" },
};

/** Bandeau d'état du centre (voir centerBanner). `action` : bouton optionnel. */
export function StatusBanner({ banner, action }) {
  const tone = TONES[banner.tone] ?? TONES.muted;
  const Icon = tone.icon;
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-inset sm:flex-row sm:items-center",
        tone.className,
      )}
    >
      <div className="flex flex-1 items-start gap-3">
        <Icon className={cn("mt-0.5 size-5 shrink-0", tone.iconClass)} aria-hidden="true" />
        <div>
          <p className="font-semibold">{banner.title}</p>
          <p className="text-sm opacity-85">{banner.message}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

/** Squelette de chargement d'une page centre. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">Chargement…</span>
      <div className="flex flex-col gap-2">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}

// ─── Formulaires ───────────────────────────────────────────────────────────

/** Section de réglages : intitulé à gauche, champs à droite (empilés sur mobile). */
export function FormSection({ title, description, children }) {
  return (
    <section className="grid gap-4 border-border/60 border-t pt-8 first:border-t-0 first:pt-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 className="font-semibold text-[0.9375rem] tracking-[-0.01em]">{title}</h2>
        {description && <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{description}</p>}
      </div>
      <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">{children}</div>
    </section>
  );
}

/** Puce sélectionnable (choix multiple), à la place d'une case à cocher. */
export function ToggleChip({ pressed, onToggle, children }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onToggle(!pressed)}
      className={cn(
        "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-70 active:duration-0",
        pressed ? "border-primary bg-primary/10 font-medium text-primary" : "border-border/80 hover:bg-muted",
      )}
    >
      {pressed && <Check className="size-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Barre d'actions flottante et translucide en bas d'un formulaire. */
export function FormActions({ status, children }) {
  return (
    <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 self-end rounded-full border border-border/60 bg-background/75 p-1.5 shadow-lg backdrop-blur-xl backdrop-saturate-150 supports-[not(backdrop-filter:blur(0))]:bg-background">
      {status && (
        <span className="px-3 text-muted-foreground text-sm" aria-live="polite">
          {status}
        </span>
      )}
      {children}
    </div>
  );
}

// ─── Liste + détail (façon Mail) ───────────────────────────────────────────

/** Vrai à partir de 1024 px (colonne de détail affichée à côté de la liste). */
/** Écran large (≥ 1024 px) : vue liste + détail côte à côte. */
export function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const update = () => setWide(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);
  return wide;
}

/**
 * Liste à gauche, détail à droite sur grand écran ; sur mobile, le détail
 * s'ouvre dans un panneau qui glisse depuis la droite (et y repart).
 * `mobileOpen` / `onMobileClose` pilotent ce panneau.
 */
export function SplitView({ list, detail, empty, mobileOpen, onMobileClose, detailLabel = "Détail" }) {
  const wide = useWide();
  return (
    <div className="flex min-h-0 flex-1 gap-5">
      <div className="flex w-full min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain pb-2 lg:w-[22rem] lg:shrink-0 xl:w-96 [&>*]:shrink-0">
        {list}
      </div>
      {wide ? (
        <div className="hidden min-w-0 flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs lg:block">
          <div className="h-full overflow-y-auto">{detail ?? empty}</div>
        </div>
      ) : (
        <Sheet open={!!mobileOpen && !!detail} onOpenChange={(o) => !o && onMobileClose?.()}>
          <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-lg">
            <SheetTitle className="sr-only">{detailLabel}</SheetTitle>
            {detail}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

/** Ligne sélectionnable d'une liste maître (bouton, état « sélectionné » teinté). */
export function SelectableRow({ selected, onSelect, leading, title, badges, subtitle, meta, trailing }) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected || undefined}
        className={cn(
          "flex w-full items-start gap-3 px-4 py-3.5 text-left outline-none transition-colors duration-200 focus-visible:bg-muted/70 active:duration-0 [-webkit-tap-highlight-color:transparent]",
          selected ? "bg-primary/[0.07] dark:bg-primary/15" : "hover:bg-muted/50 active:bg-muted",
        )}
      >
        {leading}
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span
              className={cn(
                "min-w-0 font-medium text-[0.9375rem] leading-snug tracking-[-0.005em]",
                selected && "text-primary",
              )}
            >
              {title}
            </span>
            {trailing}
          </span>
          {subtitle && <span className="mt-0.5 block truncate text-muted-foreground text-sm">{subtitle}</span>}
          {badges && <span className="mt-1.5 flex flex-wrap gap-1.5">{badges}</span>}
          {meta && <span className="mt-1 block text-muted-foreground/80 text-xs">{meta}</span>}
        </span>
      </button>
    </li>
  );
}

/** Champ de recherche arrondi avec loupe. */
export function SearchField({ value, onChange, placeholder, className }) {
  return (
    <label className={cn("relative block", className)}>
      <span className="sr-only">{placeholder}</span>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-full border border-border/70 bg-background pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
      />
    </label>
  );
}

/** Bloc de détail : titre discret en petites capitales, contenu dessous. */
export function DetailSection({ title, children, className }) {
  return (
    <section className={cn("flex flex-col gap-3 border-border/60 border-t px-6 py-5", className)}>
      <h3 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.06em]">{title}</h3>
      {children}
    </section>
  );
}
