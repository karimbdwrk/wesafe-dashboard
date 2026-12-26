import Link from "next/link";

import { ArrowRight, CalendarDays, Check, GraduationCap, School } from "lucide-react";

import { IphoneFrame } from "@/components/iphone-frame";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { ThemedShot } from "@/components/landing/themed-shot";
import { MacbookFrame } from "@/components/macbook-frame";
import { ht } from "@/lib/billing/format";
import { CENTER_PLANS } from "@/lib/billing/plans";

import formations from "../../media/landing/app-formations.png";
import formationsDark from "../../media/landing/app-formations-dark.png";
import centre from "../../media/landing/web-centre.png";
import centreDark from "../../media/landing/web-centre-dark.png";

/* Formations proposées dans le catalogue (extrait de training_categories). */
const categories = ["TFP APS", "MAC APS", "SSIAP 1", "SSIAP 2", "SSIAP 3", "SST", "MAC SST", "Cynophile", "PSE1"];

const fundings = ["CPF", "France Travail", "OPCO", "Autofinancement"];

const centerPoints = [
  "Publiez vos formations et leurs sessions dans le catalogue WeSafe",
  "Gérez les réservations et les places restantes, depuis l'app ou le site",
  "Rappels automatiques aux inscrits, messagerie et liste d'émargement PDF (Plus)",
  "Rattachez vos formateurs et recrutez-en de nouveaux avec des offres dédiées",
  "Premium : vos sessions signalées aux agents dont le recyclage approche",
];

const trainerPoints = [
  "Faites vérifier vos spécialités (SSIAP, APS, SST…) à partir de vos justificatifs",
  "Rejoignez un ou plusieurs centres sur invitation",
  "Postulez aux offres de formateur publiées par les centres",
  "Gardez votre profil candidat pour les offres d'emploi",
];

const ctaClass =
  "inline-flex h-12 items-center gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] transition-[box-shadow,filter] hover:brightness-110";

function Points({ items, className = "mt-6" }) {
  return (
    <ul className={`space-y-3 ${className}`}>
      {items.map((p) => (
        <li key={p} className="flex items-start gap-3 text-muted-foreground leading-relaxed">
          <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          {p}
        </li>
      ))}
    </ul>
  );
}

function IconTile({ icon: Icon }) {
  return (
    <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-brand-accent/10">
      <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
    </div>
  );
}

export function TrainingSection() {
  return (
    <section id="formation" className="relative scroll-mt-20 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-eyebrow text-primary">Nouveau · Formation</p>
          <h2 className="mt-4 text-title text-foreground">Se former, former, recruter. Au même endroit.</h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Les centres de formation et les formateurs de la sécurité privée rejoignent WeSafe. Les agents trouvent leur
            prochaine session près de chez eux et la réservent dans l&apos;application.
          </p>
        </Reveal>

        {/* Agents : le catalogue dans l'app */}
        <Reveal index={1} className="mt-16">
          <article className="grid overflow-hidden rounded-[28px] border border-border/70 bg-card shadow-sm lg:grid-cols-2">
            <div className="flex flex-col justify-center p-8 md:p-12">
              <IconTile icon={CalendarDays} />
              <p className="text-eyebrow text-muted-foreground">Agents et candidats</p>
              <h3 className="mt-2 text-[1.75rem] text-foreground text-title leading-tight">
                Votre prochaine formation, en quelques secondes
              </h3>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                Recyclage MAC, nouvelle spécialité ou première carte professionnelle : comparez les sessions près de
                chez vous et réservez votre place dans l&apos;application. Le règlement se fait directement auprès du
                centre.
              </p>
              <p className="mt-3 text-muted-foreground leading-relaxed">
                L&apos;app vous prévient quand une carte arrive à échéance, et oriente les débutants vers les formations
                qui ouvrent les portes du métier.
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
                  <Link href="/formations" className={ctaClass}>
                    Voir les formations
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Press>
              </div>
            </div>

            <div className="flex items-center justify-center bg-linear-to-br from-primary/[0.06] to-brand-accent/[0.04] px-6 py-12">
              <IphoneFrame island={false}>
                <ThemedShot
                  light={formations}
                  dark={formationsDark}
                  alt="Catalogue des formations dans l'app WeSafe : SST, MAC APS, SSIAP 1 avec dates, places et financements"
                  sizes="240px"
                />
              </IphoneFrame>
            </div>
          </article>
        </Reveal>

        {/* Centres : l'espace web du centre, MacBook en grand sous le texte */}
        <Reveal index={1} className="mt-5">
          <article
            id="formation-centres"
            className="overflow-hidden rounded-[28px] border border-border/70 bg-card shadow-sm"
          >
            <div className="grid gap-8 p-8 md:p-12 lg:grid-cols-[1fr_1.15fr] lg:gap-12">
              <div>
                <IconTile icon={School} />
                <p className="text-eyebrow text-muted-foreground">Centres de formation</p>
                <h3 className="mt-2 text-[1.75rem] text-foreground text-title leading-tight">
                  Remplissez vos sessions
                </h3>
                <p className="mt-4 text-muted-foreground text-sm">
                  Formule Standard gratuite, Plus et Premium à partir de {ht(CENTER_PLANS.center_plus.monthlyHT)}/mois.{" "}
                  <Link
                    href="/tarifs#centres"
                    className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                  >
                    Voir les formules
                  </Link>
                </p>
                <div className="mt-8">
                  <Press lift={2}>
                    <Link href="/auth/register?role=center" className={ctaClass}>
                      Inscrire mon centre
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Press>
                </div>
              </div>
              <Points items={centerPoints} className="lg:pt-2" />
            </div>

            <div className="bg-linear-to-b from-transparent to-primary/[0.06] px-4 pt-4 pb-12 sm:px-10 md:px-16 md:pb-16">
              <MacbookFrame tilt={false} className="mx-auto w-full max-w-4xl">
                <ThemedShot
                  light={centre}
                  dark={centreDark}
                  alt="Espace centre de formation sur wesafeapp.fr : demandes, sessions à venir, remplissage et documents légaux"
                  sizes="(min-width: 1024px) 800px, 100vw"
                />
              </MacbookFrame>
            </div>
          </article>
        </Reveal>

        {/* Formateurs */}
        <Reveal index={1} className="mt-5">
          <article
            id="formation-formateurs"
            className="grid gap-8 rounded-[28px] border border-border/70 bg-card p-8 shadow-sm md:p-12 lg:grid-cols-[1fr_1.15fr] lg:items-center"
          >
            <div>
              <IconTile icon={GraduationCap} />
              <p className="text-eyebrow text-muted-foreground">Formateurs</p>
              <h3 className="mt-2 text-[1.75rem] text-foreground text-title leading-tight">
                Enseignez là où on a besoin de vous
              </h3>
              <p className="mt-4 text-muted-foreground text-sm">
                L&apos;espace formateur se trouve dans l&apos;application WeSafe.{" "}
                <Link
                  href="#telecharger"
                  className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                >
                  Télécharger l&apos;application
                </Link>
              </p>
            </div>
            <Points items={trainerPoints} />
          </article>
        </Reveal>
      </div>
    </section>
  );
}
