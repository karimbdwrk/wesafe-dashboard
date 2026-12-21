import Link from "next/link";

import { GraduationCap } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { Figure, LinkList } from "@/components/landing/landing-ui";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { PublicTrainingCard } from "@/components/trainings/public-training-card";
import { landingJobs, landingPath, METIERS } from "@/lib/job-landings";
import { centerPath } from "@/lib/public-paths";
import { collectionPage } from "@/lib/seo/jsonld";
import { FUNDING_OPTIONS, formatPrice } from "@/lib/training/catalog";
import {
  capitalize,
  liveTrainingLandings,
  trainingLandingCrumbs,
  trainingLandingDescription,
  trainingLandingPath,
  trainingLandingStats,
  trainingLandingTitle,
} from "@/lib/training-landings";

/**
 * Page d'atterrissage des formations (/formation/<type>, /formation/<département>,
 * /formation/<type>/<département>), rendue côté serveur : chiffres calculés sur
 * le catalogue public, liste des formations, villes, centres, emplois et pages voisines.
 */

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const longDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const LINK = "font-medium text-primary underline-offset-2 hover:underline";

function relatedLinks({ type, department }, allTrainings, categories) {
  const live = liveTrainingLandings(allTrainings, categories);
  const hint = (p) => plural(p.trainings.length, "formation", "formations");
  const byCount = (a, b) => b.trainings.length - a.trainings.length;
  const parents = [];
  if (type && department) {
    const all = live.find((p) => p.type?.code === type.code && !p.department);
    const area = live.find((p) => p.department?.code === department.code && !p.type);
    if (all) parents.push({ href: all.path, label: `${capitalize(type.name)} : toute la France`, hint: hint(all) });
    if (area) parents.push({ href: area.path, label: `Toutes les formations – ${department.label}`, hint: hint(area) });
  }
  return {
    parents,
    departments: type
      ? live
          .filter((p) => p.type?.code === type.code && p.department && p.department.code !== department?.code)
          .sort(byCount)
          .map((p) => ({ href: p.path, label: p.department.label, hint: hint(p) }))
      : [],
    types: department
      ? live
          .filter((p) => p.department?.code === department.code && p.type && p.type.code !== type?.code)
          .sort(byCount)
          .map((p) => ({ href: p.path, label: capitalize(p.type.name), hint: hint(p) }))
      : [],
  };
}

export function TrainingLanding({ landing, trainings, allTrainings, categories, jobs }) {
  const { type, department } = landing;
  const path = trainingLandingPath(landing);
  const title = trainingLandingTitle(landing);
  const stats = trainingLandingStats(trainings);
  const related = relatedLinks(landing, allTrainings, categories);
  const labelOf = Object.fromEntries(categories.map((c) => [c.code, c.label]));
  const what = type ? `formation ${type.name}` : "formation en sécurité privée";
  const where = department ? `dans le département ${department.label}` : "partout en France";

  const summary = stats.count
    ? `${plural(stats.count, "formation", "formations")} ${type ? type.name : "en sécurité privée"} ${where}, avec ${plural(stats.sessions, "session ouverte", "sessions ouvertes")} à la réservation chez ${plural(stats.centers.length, "centre vérifié", "centres vérifiés")} par WeSafe.`
    : `Aucune ${what} n'a de session ouverte ${where} pour le moment. Les sessions publiées par les centres de formation vérifiés par WeSafe apparaîtront ici.`;

  const funding = FUNDING_OPTIONS.filter((f) => stats.funding.includes(f.code)).map((f) => f.badge);
  const price = stats.price
    ? stats.price.min === stats.price.max
      ? formatPrice(stats.price.min)
      : `${formatPrice(stats.price.min)} – ${formatPrice(stats.price.max)}`
    : "Sur demande";

  // Emplois liés : le métier auquel prépare ce type de formation, s'il a des offres en ligne
  const metier = type ? METIERS.find((m) => m.training === type.code) : null;
  const metierLanding = metier && {
    metier,
    region: null,
  };
  const metierJobs = metierLanding ? landingJobs(jobs, metierLanding) : [];

  return (
    <div className="mt-16 min-h-screen bg-background">
      <JsonLd
        data={collectionPage({
          path,
          name: title,
          description: trainingLandingDescription(landing, trainings),
          items: trainings.map((t) => ({ path: `/formations/${t.id}`, name: String(t.title).trim() })),
        })}
      />

      <div className="mx-auto max-w-6xl px-6 pt-6 pb-20 md:pt-10">
        <Breadcrumbs items={trainingLandingCrumbs(landing)} />

        <header className="mt-8 max-w-3xl">
          <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">
            {`Formation · ${type ? capitalize(type.name) : department.label}`}
          </p>
          <h1 className="mt-2 text-balance font-(family-name:--font-heading) font-bold text-[2rem] text-foreground leading-[1.1] tracking-[-0.025em] md:text-[2.5rem]">
            {title}
          </h1>
          <p className="mt-4 text-[1.0625rem] text-muted-foreground leading-relaxed">{summary}</p>
          {type?.about && <p className="mt-3 text-[0.9375rem] text-muted-foreground leading-relaxed">{type.about}</p>}
        </header>

        {stats.count > 0 && (
          <dl className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Figure
              label="Sessions ouvertes"
              value={stats.sessions}
              hint={plural(stats.count, "formation", "formations")}
            />
            <Figure label="Prochaine session" value={stats.next ? longDate(stats.next) : "—"} />
            <Figure label="Prix" value={price} />
            <Figure label="Financements" value={funding.length ? funding.join(" · ") : "À voir avec le centre"} />
          </dl>
        )}

        <section aria-labelledby="trainings-heading" className="mt-12">
          <h2 id="trainings-heading" className="mb-5 font-semibold text-foreground text-xl">
            {stats.count ? "Les formations avec des places" : "Aucune session ouverte pour le moment"}
          </h2>
          {stats.count > 0 ? (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {trainings.map((t) => (
                <li key={t.id} className="flex">
                  <PublicTrainingCard training={t} categoryLabel={labelOf[t.category_code]} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-border border-dashed bg-card px-6 py-12 text-center">
              <GraduationCap className="size-9 text-muted-foreground" aria-hidden="true" />
              <p className="max-w-md text-muted-foreground text-sm">
                Consultez{" "}
                <Link href="/formations" className={LINK}>
                  toutes les formations
                </Link>{" "}
                ou installez l&apos;app WeSafe pour suivre les nouvelles sessions. Vous êtes un centre ?{" "}
                <Link href="/auth/register?role=center" className={LINK}>
                  Publiez vos sessions
                </Link>
                .
              </p>
            </div>
          )}
        </section>

        {(stats.cities.length > 0 || stats.centers.length > 0) && (
          <section aria-labelledby="where-heading" className="mt-12 grid gap-8 md:grid-cols-2">
            <h2 id="where-heading" className="sr-only">
              Villes et centres de formation
            </h2>
            {stats.cities.length > 0 && (
              <div>
                <h3 className="font-semibold text-[0.9375rem] text-foreground">Villes</h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {stats.cities.map((c) => (
                    <li
                      key={c.name}
                      className="rounded-full bg-muted px-3 py-1.5 text-[0.8125rem] text-foreground tabular-nums"
                    >
                      {c.name} <span className="text-muted-foreground">· {c.n}</span>
                    </li>
                  ))}
                  {stats.remote > 0 && (
                    <li className="rounded-full bg-muted px-3 py-1.5 text-[0.8125rem] text-foreground tabular-nums">
                      À distance <span className="text-muted-foreground">· {stats.remote}</span>
                    </li>
                  )}
                </ul>
              </div>
            )}
            {stats.centers.length > 0 && (
              <div>
                <h3 className="font-semibold text-[0.9375rem] text-foreground">Centres de formation</h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {stats.centers.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={centerPath(c)}
                        className="inline-flex rounded-full bg-primary/10 px-3 py-1.5 font-medium text-[0.8125rem] text-primary transition-colors hover:bg-primary/15"
                      >
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {metierJobs.length > 0 && (
          <section aria-labelledby="jobs-heading" className="mt-12">
            <h2 id="jobs-heading" className="font-semibold text-foreground text-xl">
              Trouver un emploi ensuite
            </h2>
            <p className="mt-2 text-[0.9375rem] text-muted-foreground leading-relaxed">
              {`${plural(metierJobs.length, "offre", "offres")} d'emploi ${metier.label} en ligne : `}
              <Link href={landingPath(metierLanding)} className={LINK}>
                voir les offres
              </Link>
              .
            </p>
          </section>
        )}

        {(related.parents.length > 0 || related.departments.length > 0 || related.types.length > 0) && (
          <section aria-labelledby="related-heading" className="mt-12">
            <h2 id="related-heading" className="font-semibold text-foreground text-xl">
              Voir aussi
            </h2>
            <div className="mt-5 grid gap-8 md:grid-cols-2">
              <LinkList title="Élargir la recherche" links={related.parents} />
              {type && (
                <LinkList title={`${capitalize(type.name)} dans d'autres départements`} links={related.departments} />
              )}
              {department && <LinkList title={`Autres formations – ${department.label}`} links={related.types} />}
            </div>
          </section>
        )}

        <section className="mt-12 flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold text-foreground">Réservez dans l&apos;app WeSafe</h2>
            <p className="mt-1 text-muted-foreground text-sm">
              La réservation est gratuite. Le centre confirme votre place, puis vous réglez directement auprès de lui.
            </p>
          </div>
          <AppStoreBadges height={40} />
        </section>
      </div>
    </div>
  );
}
