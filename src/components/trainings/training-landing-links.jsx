import Link from "next/link";

import { capitalize, liveTrainingLandings } from "@/lib/training-landings";

/**
 * Liens vers les pages /formation/… qui ont des sessions ouvertes (sous le
 * catalogue /formations, rendus côté serveur) : par formation, puis par département.
 */
export function TrainingLandingLinks({ trainings, categories }) {
  const pages = liveTrainingLandings(trainings, categories).sort((a, b) => b.trainings.length - a.trainings.length);
  const groups = [
    {
      title: "Par formation",
      links: pages.filter((p) => p.type && !p.department).map((p) => ({ ...p, label: capitalize(p.type.name) })),
    },
    {
      title: "Par département",
      links: pages.filter((p) => p.department && !p.type).map((p) => ({ ...p, label: p.department.label })),
    },
  ].filter((g) => g.links.length);
  if (!groups.length) return null;

  return (
    <section aria-labelledby="training-links-heading" className="border-border/60 border-t px-6 py-12">
      <div className="mx-auto max-w-6xl">
        <h2 id="training-links-heading" className="font-semibold text-foreground text-lg">
          Formations par type et par département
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
                      <span className="text-muted-foreground tabular-nums">{p.trainings.length}</span>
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
