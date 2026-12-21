import Link from "next/link";

import { BadgeCheck, Building2, ChevronRight, MapPin } from "lucide-react";

import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { cn } from "@/lib/utils";

/**
 * Annuaire public (entreprises validées, centres vérifiés) : liste groupée
 * rendue côté serveur, chaque ligne mène à la fiche (src/lib/public-paths.js).
 */
export function OrgDirectory({ crumbs, eyebrow, title, intro, items, empty, children }) {
  return (
    <div className="mt-16 min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 pt-6 pb-20 md:pt-10">
        <Breadcrumbs items={crumbs} />

        <header className="mt-8">
          <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">{eyebrow}</p>
          <h1 className="mt-2 text-balance font-(family-name:--font-heading) font-bold text-[2rem] text-foreground leading-[1.1] tracking-[-0.025em] md:text-[2.5rem]">
            {title}
          </h1>
          <p className="mt-4 text-[1.0625rem] text-muted-foreground leading-relaxed">{intro}</p>
        </header>

        {items.length > 0 ? (
          <ul className="mt-10 divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/70 bg-card">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="group flex items-center gap-3.5 px-4 py-3.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60 active:bg-muted"
                >
                  {item.logo_url ? (
                    // biome-ignore lint/performance/noImgElement: logo du bucket public, dimensions variables
                    <img
                      src={item.logo_url}
                      alt=""
                      loading="lazy"
                      className="size-11 shrink-0 rounded-xl border border-border/60 bg-white object-cover"
                    />
                  ) : (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted">
                      <Building2 className="size-5 text-muted-foreground" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="line-clamp-2 font-semibold text-[0.9375rem] text-foreground leading-snug tracking-[-0.01em]">
                        {item.name}
                      </span>
                      {item.verified && <BadgeCheck className="size-4 shrink-0 text-primary" aria-label="Vérifié" />}
                    </span>
                    {item.place && (
                      <span className="mt-0.5 flex items-center gap-1 text-[0.8125rem] text-muted-foreground">
                        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.place}</span>
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 font-medium text-[0.75rem] tabular-nums",
                      item.count > 0 ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {item.countLabel}
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-10 rounded-[20px] border border-border/70 border-dashed px-6 py-12 text-center">
            <p className="text-[0.9375rem] text-muted-foreground">{empty}</p>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}

/** « 1 offre », « 3 offres », « Aucune offre » */
export const countLabel = (n, one, many, none) => (n === 0 ? none : `${n} ${n > 1 ? many : one}`);
