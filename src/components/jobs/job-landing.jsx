import Link from "next/link";

import { Briefcase, ChevronRight } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { JobGrid } from "@/components/jobs/job-grid";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import {
  landingCrumbs,
  landingDescription,
  landingPath,
  landingStats,
  landingTitle,
  liveLandings,
} from "@/lib/job-landings";
import { companyPath, isPublicCompany } from "@/lib/public-paths";
import { collectionPage } from "@/lib/seo/jsonld";

/**
 * Page d'atterrissage des offres (/offres/<métier>, /offres/<région>,
 * /offres/<métier>/<région>), rendue côté serveur : chiffres calculés sur les
 * offres en ligne, liste des offres, villes, recruteurs, formation et pages voisines.
 */

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const euros = (v) => `${Math.round(v).toLocaleString("fr-FR")} €`;
const range = ({ min, max }, unit) =>
  min === max ? `${euros(min)} ${unit}` : `de ${euros(min)} à ${euros(max)} ${unit}`;
const longDate = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const LINK = "font-medium text-primary underline-offset-2 hover:underline";

function Figure({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card px-4 py-3.5">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold text-[1.0625rem] text-foreground tabular-nums tracking-[-0.01em]">{value}</dd>
      {hint && <dd className="mt-0.5 text-[0.75rem] text-muted-foreground">{hint}</dd>}
    </div>
  );
}

function LinkList({ title, links }) {
  if (!links.length) return null;
  return (
    <div>
      <h3 className="font-semibold text-[0.9375rem] text-foreground">{title}</h3>
      <ul className="mt-3 divide-y divide-border/60 overflow-hidden rounded-[18px] border border-border/70 bg-card">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="group flex items-center justify-between gap-3 px-4 py-3 text-[0.9375rem] outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60"
            >
              <span className="min-w-0 text-foreground">{l.label}</span>
              <span className="flex shrink-0 items-center gap-2 text-[0.8125rem] text-muted-foreground tabular-nums">
                {l.hint}
                <ChevronRight
                  className="size-4 opacity-50 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pages voisines ayant des offres : même métier ailleurs, autres métiers dans la région, niveaux au-dessus. */
function relatedLinks({ metier, region }, allJobs) {
  const live = liveLandings(allJobs);
  const hint = (p) => plural(p.jobs.length, "offre", "offres");
  const sameMetier = metier ? live.filter((p) => p.metier === metier && p.region && p.region !== region) : [];
  const sameRegion = region ? live.filter((p) => p.region === region && p.metier && p.metier !== metier) : [];
  const parents = [];
  if (metier && region) {
    const all = live.find((p) => p.metier === metier && !p.region);
    const area = live.find((p) => p.region === region && !p.metier);
    if (all) parents.push({ href: all.path, label: `${metier.short} : toute la France`, hint: hint(all) });
    if (area) parents.push({ href: area.path, label: `Tous les métiers ${region.in}`, hint: hint(area) });
  }
  const byCount = (a, b) => b.jobs.length - a.jobs.length;
  return {
    parents,
    regions: sameMetier
      .sort(byCount)
      .map((p) => ({ href: p.path, label: `${metier.short} ${p.region.in}`, hint: hint(p) })),
    metiers: sameRegion.sort(byCount).map((p) => ({ href: p.path, label: p.metier.short, hint: hint(p) })),
  };
}

export function JobLanding({ landing, jobs, allJobs }) {
  const { metier, region } = landing;
  const path = landingPath(landing);
  const title = landingTitle(landing);
  const stats = landingStats(jobs);
  const where = region ? region.in : "partout en France";
  const what = metier ? metier.label : "en sécurité privée";
  const related = relatedLinks(landing, allJobs);
  const latest = jobs.reduce((d, j) => (j.created_at > d ? j.created_at : d), "");

  const summary = stats.count
    ? [
        `${plural(stats.count, "offre", "offres")} d'emploi ${what} ${where}`,
        stats.companies.length
          ? `, publiée${stats.count > 1 ? "s" : ""} par ${plural(stats.companies.length, "entreprise de sécurité validée", "entreprises de sécurité validées")}`
          : "",
        stats.cdi || stats.cdd
          ? ` : ${[stats.cdi && `${stats.cdi} en CDI`, stats.cdd && `${stats.cdd} en CDD`].filter(Boolean).join(", ")}`
          : "",
        stats.lastMinute ? `, dont ${plural(stats.lastMinute, "mission Last Minute", "missions Last Minute")}` : "",
        ".",
      ].join("")
    : `Aucune offre d'emploi ${what} ${where} n'est en ligne pour le moment. Les offres publiées par les entreprises de sécurité validées par WeSafe apparaîtront ici.`;

  const salary = [stats.monthly && range(stats.monthly, "par mois"), stats.hourly && range(stats.hourly, "de l'heure")]
    .filter(Boolean)
    .join(" · ");

  const companies = stats.companies.map((c) => ({
    href: isPublicCompany(c) ? companyPath(c) : null,
    label: c.name,
    hint: plural(c.offers, "offre", "offres"),
  }));

  return (
    <div className="mt-16 min-h-screen bg-background">
      <JsonLd
        data={collectionPage({
          path,
          name: title,
          description: landingDescription(landing, jobs),
          items: jobs.map((j) => ({ path: `/jobs/${j.id}`, name: String(j.title).trim() })),
        })}
      />

      <div className="mx-auto max-w-5xl px-6 pt-6 pb-20 md:pt-10">
        <Breadcrumbs items={landingCrumbs(landing)} />

        <header className="mt-8 max-w-3xl">
          <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">
            {`Emploi · ${metier ? metier.short : region.name}`}
          </p>
          <h1 className="mt-2 text-balance font-(family-name:--font-heading) font-bold text-[2rem] text-foreground leading-[1.1] tracking-[-0.025em] md:text-[2.5rem]">
            {title}
          </h1>
          <p className="mt-4 text-[1.0625rem] text-muted-foreground leading-relaxed">{summary}</p>
          {metier && <p className="mt-3 text-[0.9375rem] text-muted-foreground leading-relaxed">{metier.about}</p>}
        </header>

        {stats.count > 0 && (
          <dl className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Figure label="Offres en ligne" value={stats.count} hint={latest && `Dernière le ${longDate(latest)}`} />
            <Figure label="CDI · CDD" value={`${stats.cdi} · ${stats.cdd}`} />
            <Figure label="Salaire annoncé" value={salary || "Selon profil"} />
            <Figure label="Missions Last Minute" value={stats.lastMinute} />
          </dl>
        )}

        <section aria-labelledby="offers-heading" className="mt-12">
          <h2 id="offers-heading" className="mb-5 font-semibold text-foreground text-xl">
            {stats.count ? "Les offres en ligne" : "Aucune offre pour le moment"}
          </h2>
          {stats.count > 0 ? (
            <JobGrid jobs={jobs} />
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-border border-dashed bg-card px-6 py-12 text-center">
              <Briefcase className="size-9 text-muted-foreground" aria-hidden="true" />
              <p className="max-w-md text-muted-foreground text-sm">
                Consultez{" "}
                <Link href="/jobs" className={LINK}>
                  toutes les offres d&apos;emploi
                </Link>{" "}
                ou installez l&apos;app WeSafe pour être prévenu des nouvelles offres.
              </p>
            </div>
          )}
        </section>

        {(stats.cities.length > 0 || companies.length > 0) && (
          <section aria-labelledby="where-heading" className="mt-12 grid gap-8 md:grid-cols-2">
            <h2 id="where-heading" className="sr-only">
              Villes et entreprises qui recrutent
            </h2>
            {stats.cities.length > 0 && (
              <div>
                <h3 className="font-semibold text-[0.9375rem] text-foreground">Villes qui recrutent</h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {stats.cities.map((c) => (
                    <li
                      key={c.name}
                      className="rounded-full bg-muted px-3 py-1.5 text-[0.8125rem] text-foreground tabular-nums"
                    >
                      {c.name} <span className="text-muted-foreground">· {c.n}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {companies.length > 0 && (
              <div>
                <h3 className="font-semibold text-[0.9375rem] text-foreground">Entreprises qui recrutent</h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {companies.map((c) => (
                    <li key={c.label}>
                      {c.href ? (
                        <Link
                          href={c.href}
                          className="inline-flex rounded-full bg-primary/10 px-3 py-1.5 font-medium text-[0.8125rem] text-primary transition-colors hover:bg-primary/15"
                        >
                          {c.label}
                        </Link>
                      ) : (
                        <span className="inline-flex rounded-full bg-muted px-3 py-1.5 text-[0.8125rem] text-foreground">
                          {c.label}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {metier?.training && (
          <section aria-labelledby="training-heading" className="mt-12">
            <h2 id="training-heading" className="font-semibold text-foreground text-xl">
              Se former au métier
            </h2>
            <p className="mt-2 text-[0.9375rem] text-muted-foreground leading-relaxed">
              Les centres de formation vérifiés par WeSafe publient leurs sessions sur la page{" "}
              <Link href={`/formations?categorie=${metier.training}`} className={LINK}>
                Formations
              </Link>
              . La réservation se fait dans l&apos;app.
            </p>
          </section>
        )}

        {(related.parents.length > 0 || related.regions.length > 0 || related.metiers.length > 0) && (
          <section aria-labelledby="related-heading" className="mt-12">
            <h2 id="related-heading" className="font-semibold text-foreground text-xl">
              Voir aussi
            </h2>
            <div className="mt-5 grid gap-8 md:grid-cols-2">
              <LinkList title="Élargir la recherche" links={related.parents} />
              {metier && <LinkList title={`${metier.short} dans d'autres régions`} links={related.regions} />}
              {region && <LinkList title={`Autres métiers ${region.in}`} links={related.metiers} />}
            </div>
          </section>
        )}

        <section className="mt-12 flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold text-foreground">Postulez dans l&apos;app WeSafe</h2>
            <p className="mt-1 text-muted-foreground text-sm">
              Créez votre profil une fois, puis postulez en un geste et suivez vos candidatures.
            </p>
          </div>
          <AppStoreBadges height={40} />
        </section>
      </div>
    </div>
  );
}
