import Link from "next/link";

import { liveLandings } from "@/lib/job-landings";

/**
 * Liens vers les pages /offres/… qui ont des offres (sous la liste /jobs,
 * rendus côté serveur) : par métier, puis par région.
 */
export function LandingLinks({ jobs }) {
  const pages = liveLandings(jobs).sort((a, b) => b.jobs.length - a.jobs.length);
  const groups = [
    {
      title: "Par métier",
      links: pages.filter((p) => p.metier && !p.region).map((p) => ({ ...p, label: p.metier.short })),
    },
    {
      title: "Par région",
      links: pages.filter((p) => p.region && !p.metier).map((p) => ({ ...p, label: p.region.name })),
    },
  ].filter((g) => g.links.length);
  if (!groups.length) return null;

  return (
    <section aria-labelledby="landing-links-heading" className="border-border/60 border-t bg-background">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <h2 id="landing-links-heading" className="font-semibold text-foreground text-lg">
          Offres d&apos;emploi par métier et par région
        </h2>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          {groups.map((group) => (
            <div key={group.title}>
              <h3 className="text-[0.8125rem] text-muted-foreground">{group.title}</h3>
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {group.links.map((p) => (
                  <li key={p.path}>
                    <Link
                      href={p.path}
                      className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-[0.8125rem] text-foreground transition-colors hover:bg-muted/70"
                    >
                      {p.label}
                      <span className="text-muted-foreground tabular-nums">{p.jobs.length}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
