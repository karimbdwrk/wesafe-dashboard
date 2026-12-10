import Link from "next/link";

import { ArrowRight, BadgeCheck, CalendarDays, Check, GraduationCap, MapPin, School, Users } from "lucide-react";

import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { cn } from "@/lib/utils";

/* Formations proposées dans le catalogue (extrait de training_categories). */
const categories = ["TFP APS", "MAC APS", "SSIAP 1", "SSIAP 2", "SSIAP 3", "SST", "MAC SST", "Cynophile", "PSE1"];

const fundings = ["CPF", "France Travail", "OPCO", "Autofinancement"];

const audiences = [
  {
    id: "centres",
    icon: School,
    eyebrow: "Centres de formation",
    title: "Remplissez vos sessions",
    points: [
      "Publiez vos formations et leurs sessions dans le catalogue WeSafe",
      "Confirmez ou refusez les réservations, suivez les places restantes",
      "Rattachez vos formateurs et assignez-les à vos sessions",
      "Recrutez de nouveaux formateurs avec des offres dédiées",
    ],
    note: "Formule Standard gratuite, Plus et Premium à partir de 39 €/mois.",
    noteLink: { label: "Voir les formules", href: "/tarifs#centres" },
    cta: { label: "Inscrire mon centre", href: "/auth/register?role=center" },
  },
  {
    id: "formateurs",
    icon: GraduationCap,
    eyebrow: "Formateurs",
    title: "Enseignez là où on a besoin de vous",
    points: [
      "Faites vérifier vos spécialités (SSIAP, APS, SST…) à partir de vos justificatifs",
      "Rejoignez un ou plusieurs centres sur invitation",
      "Postulez aux offres de formateur publiées par les centres",
      "Gardez votre profil candidat pour les offres d'emploi",
    ],
    note: "L'espace formateur se trouve dans l'application WeSafe.",
    cta: { label: "Télécharger l'application", href: "#telecharger" },
  },
];

export function TrainingSection() {
  return (
    <section id="formation" className="relative py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-eyebrow text-primary">Nouveau · Formation</p>
          <h2 className="mt-4 text-title text-foreground">Se former, former, recruter. Au même endroit.</h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            WeSafe accueille désormais les centres de formation et les formateurs de la sécurité privée. Les agents
            trouvent leur prochaine formation et la réservent depuis l'application.
          </p>
        </Reveal>

        {/* Catalogue : le point d'entrée côté agents */}
        <Reveal index={1} className="mt-16">
          <article className="grid overflow-hidden rounded-[28px] border border-border/70 bg-card shadow-sm lg:grid-cols-2">
            <div className="flex flex-col justify-center p-8 md:p-12">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-brand-accent/10">
                <CalendarDays className="h-6 w-6 text-primary" aria-hidden="true" />
              </div>
              <p className="text-eyebrow text-muted-foreground">Agents et candidats</p>
              <h3 className="mt-2 text-[1.75rem] text-foreground text-title leading-tight">
                Votre prochaine formation, en quelques secondes
              </h3>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                Recyclage MAC, nouvelle spécialité ou première carte professionnelle : comparez les sessions des centres
                vérifiés près de chez vous, réservez votre place dans l'application et réglez directement auprès du
                centre.
              </p>

              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Formations disponibles">
                {categories.map((c) => (
                  <li
                    key={c}
                    className="rounded-full border border-border/70 bg-secondary/60 px-3 py-1 font-medium text-[0.8125rem] text-foreground"
                  >
                    {c}
                  </li>
                ))}
              </ul>

              <p className="mt-5 text-muted-foreground text-sm">
                Financements acceptés selon les centres : {fundings.join(", ")}.
              </p>

              <div className="mt-8">
                <Press lift={2}>
                  <Link
                    href="/formations"
                    className="inline-flex h-12 items-center gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] transition-[box-shadow,filter] hover:brightness-110"
                  >
                    Voir les formations
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Press>
              </div>
            </div>

            <div className="relative flex items-center justify-center bg-linear-to-br from-primary/[0.06] to-brand-accent/[0.04] p-6 md:p-12">
              <CatalogVisual />
            </div>
          </article>
        </Reveal>

        {/* Centres et formateurs */}
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {audiences.map((a, i) => (
            <Reveal key={a.id} index={i} className="flex">
              <article
                id={`formation-${a.id}`}
                className="flex w-full flex-col rounded-[28px] border border-border/70 bg-card p-8 shadow-sm md:p-10"
              >
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-brand-accent/10">
                  <a.icon className="h-6 w-6 text-primary" aria-hidden="true" />
                </div>
                <p className="text-eyebrow text-muted-foreground">{a.eyebrow}</p>
                <h3 className="mt-2 text-headline text-[1.375rem] text-foreground">{a.title}</h3>

                <ul className="mt-6 flex-1 space-y-3">
                  {a.points.map((p) => (
                    <li key={p} className="flex items-start gap-3 text-muted-foreground leading-relaxed">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      {p}
                    </li>
                  ))}
                </ul>

                <div className="mt-8 flex flex-col gap-4 border-border/70 border-t pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-muted-foreground text-sm">
                    {a.note}
                    {a.noteLink && (
                      <>
                        {" "}
                        <Link
                          href={a.noteLink.href}
                          className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                        >
                          {a.noteLink.label}
                        </Link>
                      </>
                    )}
                  </p>
                  <Press className="shrink-0">
                    <Link
                      href={a.cta.href}
                      className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm tracking-[-0.005em] hover:underline hover:underline-offset-4"
                    >
                      {a.cta.label}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Press>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Aperçu du catalogue : illustration décorative ─── */

const sessions = [
  {
    title: "SSIAP 1",
    center: "Centre vérifié",
    dates: "3 – 14 févr.",
    place: "Paris 11e",
    seats: "4 places restantes",
    funding: "CPF",
    urgent: true,
  },
  {
    title: "MAC APS",
    center: "Centre vérifié",
    dates: "10 – 13 mars",
    place: "Lyon",
    seats: "8 places",
    funding: "France Travail",
  },
  {
    title: "SST",
    center: "Centre vérifié",
    dates: "24 – 25 mars",
    place: "Marseille",
    seats: "10 places",
    funding: "OPCO",
  },
];

function CatalogVisual() {
  return (
    <div className="w-full max-w-sm space-y-3" aria-hidden="true">
      {sessions.map((s, i) => (
        <div
          key={s.title}
          className={cn(
            "rounded-2xl border border-border/70 bg-card p-4 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.18)]",
            /* Les sessions suivantes reculent, comme une liste qu'on fait défiler */
            i === 1 && "mx-2 shadow-none",
            i === 2 && "mx-4 opacity-80 shadow-none",
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">{s.title}</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[0.75rem] text-muted-foreground">
                <BadgeCheck className="h-3.5 w-3.5 text-primary" />
                {s.center}
              </p>
            </div>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-[0.6875rem] text-primary">
              {s.funding}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              {s.dates}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {s.place}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1",
                s.urgent && "font-medium text-amber-600 dark:text-amber-400",
              )}
            >
              <Users className="h-3.5 w-3.5" />
              {s.seats}
            </span>
          </div>
          {i === 0 && (
            <div className="mt-4 flex h-9 items-center justify-center rounded-xl bg-linear-to-r from-primary to-brand-secondary font-semibold text-[0.8125rem] text-primary-foreground">
              Réserver ma place
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
