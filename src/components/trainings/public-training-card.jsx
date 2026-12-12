import Link from "next/link";

import { BadgeCheck, ChevronRight } from "lucide-react";

import { FUNDING_OPTIONS, formatPrice, formatSessionDates, locationLabel } from "@/lib/training/catalog";
import { hasVerifiedBadge, isHighlightedCenter, seatsLeft } from "@/lib/training/public";
import { cn } from "@/lib/utils";

/** Carte d'une formation du catalogue public (liste /formations et page centre). */
export function PublicTrainingCard({ training, categoryLabel, showCenter = true }) {
  const center = training.training_centers;
  const next = training.openSessions[0];
  const others = training.openSessions.length - 1;
  const left = seatsLeft(next);
  const place = training.location_type === "remote" ? "À distance" : training.city || center?.city;
  const funding = FUNDING_OPTIONS.filter((f) => training.funding_options?.includes(f.code));
  const highlighted = isHighlightedCenter(center?.subscription_status);
  const meta = [
    place && (training.location_type === "hybrid" ? `${place} · ${locationLabel("hybrid")}` : place),
    training.duration_hours && `${Number(training.duration_hours).toLocaleString("fr-FR")} h`,
  ].filter(Boolean);

  return (
    <Link
      href={`/formations/${training.id}`}
      className={cn(
        "group flex flex-col rounded-[24px] border bg-card p-6 outline-none transition-[border-color,box-shadow,transform] duration-200 [-webkit-tap-highlight-color:transparent] hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-20px_rgb(0_0_0/0.25)] focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.99] motion-reduce:transform-none",
        highlighted ? "border-primary/40" : "border-border/70",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {(categoryLabel || highlighted) && (
            <p className="font-semibold text-[0.75rem] text-primary tracking-[0.01em]">
              {[categoryLabel, highlighted && "Mis en avant"].filter(Boolean).join(" · ")}
            </p>
          )}
          <h3 className="mt-1 font-semibold text-[1.125rem] text-foreground leading-snug tracking-[-0.015em]">
            {training.title}
          </h3>
          {showCenter && center && (
            <p className="mt-1 flex items-center gap-1 text-[0.875rem] text-muted-foreground">
              <span className="truncate">{center.name}</span>
              {hasVerifiedBadge(center.subscription_status) && (
                <BadgeCheck className="size-4 shrink-0 text-primary" aria-label="Centre vérifié" />
              )}
            </p>
          )}
        </div>
        {training.price_cents != null && (
          <p className="shrink-0 font-semibold text-[1.0625rem] text-foreground tabular-nums tracking-[-0.01em]">
            {formatPrice(training.price_cents)}
          </p>
        )}
      </div>

      <div className="mt-5 rounded-2xl bg-muted/60 px-4 py-3">
        <p className="text-[0.75rem] text-muted-foreground">
          Prochaine session{others > 0 ? ` · ${others} autre${others > 1 ? "s" : ""} date${others > 1 ? "s" : ""}` : ""}
        </p>
        <p className="mt-0.5 flex items-center justify-between gap-3 font-semibold text-[0.9375rem] text-foreground">
          {formatSessionDates(next.start_date, next.end_date)}
          {left <= 3 && (
            <span className="shrink-0 font-medium text-[0.75rem] text-amber-700 dark:text-amber-400">
              {left === 1 ? "Dernière place" : `${left} places`}
            </span>
          )}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[0.8125rem] text-muted-foreground">
          {[...meta, ...funding.map((f) => f.badge)].join(" · ")}
        </p>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
    </Link>
  );
}
