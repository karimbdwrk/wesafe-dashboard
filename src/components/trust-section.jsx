import Link from "next/link";

import { ArrowRight, BadgeCheck, EyeOff, FileLock2, Fingerprint, UserX } from "lucide-react";

import { Reveal } from "@/components/landing/motion/reveal";

/*
 * Confiance : uniquement des mesures en place (voir wesafe-app/CLAUDE.md,
 * « Lecture des profils », buckets privés, profile_sensitive, profil public).
 */
const points = [
  {
    icon: BadgeCheck,
    title: "Chaque document vérifié",
    description:
      "Cartes CNAPS, diplômes, certifications, K-BIS des entreprises, déclaration d'activité des centres : l'équipe WeSafe les contrôle un par un.",
  },
  {
    icon: EyeOff,
    title: "Un profil vu par les bonnes personnes",
    description:
      "Votre profil n'est visible que des recruteurs et des centres avec qui vous êtes en relation. Une page publique, seulement si vous l'activez.",
  },
  {
    icon: FileLock2,
    title: "Justificatifs et contrats protégés",
    description: "Pièces, signatures et contrats sont stockés en privé et ne s'ouvrent que par des liens temporaires.",
  },
  {
    icon: Fingerprint,
    title: "Numéro de sécurité sociale à part",
    description: "Il est conservé séparément et n'est transmis à l'employeur que dans le contrat de travail.",
  },
  {
    icon: UserX,
    title: "Vous gardez la main",
    description: "Vous supprimez votre compte quand vous voulez, depuis l'application ou depuis le site.",
    link: { label: "Supprimer mon compte", href: "/supprimer-mon-compte" },
  },
];

export function TrustSection() {
  return (
    <section id="confiance" className="relative border-border/60 border-y bg-secondary/30 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-eyebrow text-primary">Confiance</p>
          <h2 className="mt-4 text-title text-foreground">Des profils vérifiés, des données protégées</h2>
          <p className="mt-4 text-body-lg text-muted-foreground">
            Recruter dans la sécurité demande de la confiance, dans les deux sens. WeSafe vérifie ce qui doit
            l&apos;être et ne montre que ce qui est nécessaire.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {points.map((p, i) => (
            <Reveal
              key={p.title}
              index={i % 3}
              /* 3 + 2 sur grand écran : les deux dernières cartes s'élargissent */
              className={i < 3 ? "flex lg:col-span-2" : "flex lg:col-span-3"}
            >
              <article className="flex w-full flex-col rounded-[24px] border border-border/70 bg-card p-7">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-brand-accent/10">
                  <p.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                </div>
                <h3 className="text-[1.0625rem] text-foreground text-headline">{p.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-relaxed">{p.description}</p>
                {p.link && (
                  <Link
                    href={p.link.href}
                    className="mt-4 inline-flex items-center gap-1.5 font-semibold text-primary text-sm hover:underline hover:underline-offset-4"
                  >
                    {p.link.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
