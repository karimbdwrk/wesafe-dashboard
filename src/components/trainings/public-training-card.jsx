import Link from "next/link";

import { BadgeCheck, CalendarDays, Clock, MapPin, Sparkles } from "lucide-react";

import { FUNDING_OPTIONS, formatPrice, formatSessionDates, locationLabel } from "@/lib/training/catalog";
import { hasVerifiedBadge, isHighlightedCenter, seatsLeft } from "@/lib/training/public";

/** Carte d'une formation du catalogue public (liste /formations et page centre). */
export function PublicTrainingCard({ training, categoryLabel, showCenter = true }) {
  const center = training.training_centers;
  const next = training.openSessions[0];
  const others = training.openSessions.length - 1;
  const left = seatsLeft(next);
  const place = training.location_type === "remote" ? "À distance" : training.city || center?.city;
  const funding = FUNDING_OPTIONS.filter((f) => training.funding_options?.includes(f.code));
  const highlighted = isHighlightedCenter(center?.subscription_status);

  return (
    <Link
      href={`/formations/${training.id}`}
      className={`group flex flex-col gap-4 rounded-2xl border bg-card p-6 transition-shadow hover:shadow-md ${
        highlighted ? "border-primary/40" : "border-border"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {categoryLabel && (
            <p className="mb-1 font-medium text-primary text-xs uppercase tracking-wider">{categoryLabel}</p>
          )}
          <h3 className="font-(family-name:--font-heading) font-semibold text-foreground text-lg leading-snug group-hover:underline">
            {training.title}
          </h3>
          {showCenter && center && (
            <p className="mt-1 flex items-center gap-1 text-muted-foreground text-sm">
              {center.name}
              {hasVerifiedBadge(center.subscription_status) && (
                <BadgeCheck className="h-4 w-4 text-primary" aria-label="Centre vérifié" />
              )}
            </p>
          )}
        </div>
        {training.price_cents != null && (
          <p className="shrink-0 font-bold text-foreground text-lg">{formatPrice(training.price_cents)}</p>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground text-sm">
        <li className="flex items-center gap-1.5">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
          {formatSessionDates(next.start_date, next.end_date)}
          {others > 0 && (
            <span className="text-xs">
              (+{others} autre{others > 1 ? "s" : ""})
            </span>
          )}
        </li>
        {place && (
          <li className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            {place}
            {training.location_type === "hybrid" && ` · ${locationLabel("hybrid")}`}
          </li>
        )}
        {training.duration_hours && (
          <li className="flex items-center gap-1.5">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {Number(training.duration_hours).toLocaleString("fr-FR")} h
          </li>
        )}
      </ul>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {funding.map((f) => (
          <span
            key={f.code}
            title={f.label}
            className="rounded-full bg-muted px-2.5 py-0.5 text-muted-foreground text-xs"
          >
            {f.badge}
          </span>
        ))}
        {left <= 3 && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800 text-xs dark:bg-amber-900/40 dark:text-amber-300">
            {left === 1 ? "Dernière place" : `${left} places restantes`}
          </span>
        )}
        {highlighted && (
          <span className="ml-auto flex items-center gap-1 text-primary text-xs">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Mis en avant
          </span>
        )}
      </div>
    </Link>
  );
}
