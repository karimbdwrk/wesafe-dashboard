import Link from "next/link";

import { ArrowRight, BadgeCheck, FileSignature, HeartHandshake, Mail } from "lucide-react";

import { AmbientBackground } from "@/components/ambient-background";
import { IphoneFrame } from "@/components/iphone-frame";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { ThemedShot } from "@/components/landing/themed-shot";
import { OG_IMAGE } from "@/lib/seo";

import accueil from "../../../../media/landing/app-accueil.png";
import accueilDark from "../../../../media/landing/app-accueil-dark.png";
import formations from "../../../../media/landing/app-formations.png";
import formationsDark from "../../../../media/landing/app-formations-dark.png";
import candidatures from "../../../../media/landing/web-candidatures.png";
import candidaturesDark from "../../../../media/landing/web-candidatures-dark.png";

/*
 * Page « À propos », volontairement courte : uniquement ce qui est vrai
 * aujourd'hui (le produit, ses publics, ses règles), sans chiffres ni équipe.
 */

const TITLE = "À propos";
const DESCRIPTION =
  "WeSafe réunit agents, entreprises de sécurité et centres de formation dans un outil pensé pour les réalités de la sécurité privée.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/a-propos" },
  openGraph: {
    images: [OG_IMAGE],
    title: TITLE,
    description: DESCRIPTION,
    url: "/a-propos",
    siteName: "WeSafe",
    locale: "fr_FR",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

const AUDIENCES = [
  {
    key: "agents",
    eyebrow: "Agents",
    title: "Des missions près de chez soi.",
    text: "Offres classiques et Last Minute, candidature en un geste, contrat signé depuis le téléphone.",
    href: "/jobs",
    link: "Voir les offres",
    media: { kind: "phone", light: accueil, dark: accueilDark, alt: "Accueil de l'app WeSafe pour les agents" },
  },
  {
    key: "entreprises",
    eyebrow: "Entreprises",
    title: "Recruter sans paperasse.",
    text: "Publier une offre, trier les candidatures, échanger avec les profils retenus et, en Premium, générer le contrat.",
    href: "/tarifs",
    link: "Voir les formules",
    media: {
      kind: "window",
      light: candidatures,
      dark: candidaturesDark,
      alt: "Candidatures d'une offre dans l'espace entreprise WeSafe",
    },
  },
  {
    key: "formation",
    eyebrow: "Centres de formation",
    title: "Remplir ses sessions.",
    text: "Publier ses formations, gérer les réservations et les formateurs, se faire connaître des agents.",
    href: "/formations",
    link: "Voir les formations",
    media: {
      kind: "phone",
      light: formations,
      dark: formationsDark,
      alt: "Catalogue des formations dans l'app WeSafe",
    },
  },
];

const PRINCIPLES = [
  {
    icon: BadgeCheck,
    title: "Vérifier",
    text: "Profils, entreprises, centres de formation et leurs documents sont vérifiés par l'équipe WeSafe.",
  },
  {
    icon: FileSignature,
    title: "Simplifier",
    text: "De l'annonce à la mission confirmée, chaque étape tient sur un écran, dans l'app comme sur le site.",
  },
  {
    icon: HeartHandshake,
    title: "Respecter",
    text: "WeSafe est gratuit pour les candidats. Les entreprises et les centres choisissent la formule qui leur convient.",
  },
];

/** Visuel d'une carte : l'appareil « dépasse » du bas de la carte. */
function Media({ media }) {
  if (media.kind === "phone") {
    return (
      <div className="absolute inset-x-0 top-10 flex justify-center">
        <IphoneFrame island={false} className="scale-[0.92]">
          <ThemedShot light={media.light} dark={media.dark} alt={media.alt} sizes="240px" />
        </IphoneFrame>
      </div>
    );
  }
  return (
    <div className="absolute top-12 left-10 w-[560px] overflow-hidden rounded-tl-2xl bg-zinc-950 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.35)] ring-1 ring-black/10 dark:ring-white/10">
      <div className="flex h-6 items-center gap-1.5 bg-zinc-900 px-3" aria-hidden="true">
        <span className="size-2 rounded-full bg-white/25" />
        <span className="size-2 rounded-full bg-white/25" />
        <span className="size-2 rounded-full bg-white/25" />
      </div>
      <div className="aspect-[16/10]">
        <ThemedShot light={media.light} dark={media.dark} alt={media.alt} sizes="560px" />
      </div>
    </div>
  );
}

export default function AProposPage() {
  return (
    <div className="bg-background">
      {/* Introduction */}
      <section className="relative overflow-hidden pt-32 pb-16 md:pt-44 md:pb-24">
        <AmbientBackground variant="hero" />
        <Reveal fade={false} y={12} className="relative mx-auto max-w-3xl px-6 text-center">
          <p className="text-eyebrow text-primary">À propos</p>
          <h1 className="mt-4 text-display text-foreground">
            Pensé pour la{" "}
            <span className="bg-linear-to-r from-primary via-brand-secondary to-brand-accent bg-clip-text text-transparent">
              sécurité privée
            </span>
            .
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-body-lg text-muted-foreground">
            Cartes professionnelles, habilitations SSIAP, recyclages, missions à pourvoir dans l&apos;heure : le secteur
            a ses propres règles, que les plateformes généralistes ignorent. WeSafe est construit autour d&apos;elles,
            pour les agents, les entreprises de sécurité et les centres de formation.
          </p>
        </Reveal>
      </section>

      {/* Pour qui */}
      <section className="mx-auto max-w-7xl px-6 pb-20 md:pb-32">
        <div className="grid gap-5 md:grid-cols-3">
          {AUDIENCES.map((a, i) => (
            <Reveal key={a.key} index={i}>
              <article className="flex h-full flex-col overflow-hidden rounded-[28px] border border-border/70 bg-card">
                <div className="p-7 pb-0 md:p-8 md:pb-0">
                  <p className="text-eyebrow text-muted-foreground">{a.eyebrow}</p>
                  <h2 className="mt-2 text-[1.5rem] text-foreground text-title leading-tight">{a.title}</h2>
                  <p className="mt-3 text-muted-foreground leading-relaxed">{a.text}</p>
                  <Link
                    href={a.href}
                    className="group mt-4 inline-flex items-center gap-1 font-medium text-primary text-sm"
                  >
                    {a.link}
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
                <div className="relative mt-8 h-72 overflow-hidden bg-linear-to-b from-primary/8 to-brand-accent/4">
                  <Media media={a.media} />
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Principes */}
      <section className="border-border/60 border-y bg-secondary/40 py-20 md:py-28">
        <div className="mx-auto max-w-5xl px-6">
          <Reveal className="max-w-2xl">
            <h2 className="text-title text-foreground">Trois règles, appliquées partout.</h2>
          </Reveal>
          <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-12">
            {PRINCIPLES.map(({ icon: Icon, title, text }, i) => (
              <Reveal key={title} index={i}>
                <Icon className="size-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-headline text-foreground">{title}</h3>
                <p className="mt-2 text-muted-foreground leading-relaxed">{text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section className="py-20 md:py-28">
        <Reveal className="mx-auto max-w-2xl px-6 text-center">
          <h2 className="text-title text-foreground">Une question, une idée ?</h2>
          <p className="mx-auto mt-4 max-w-lg text-body-lg text-muted-foreground">
            WeSafe évolue avec celles et ceux qui l&apos;utilisent. Écrivez-nous, on vous répond.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Press>
              <Link
                href="/contact"
                className="inline-flex h-12 items-center gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] transition-[filter] hover:brightness-110"
              >
                <Mail className="size-4" aria-hidden="true" />
                Nous écrire
              </Link>
            </Press>
            <Press>
              <Link
                href="/auth/register"
                className="inline-flex h-12 items-center gap-2 rounded-[16px] border border-border bg-background px-6 font-semibold text-foreground tracking-[-0.01em] transition-colors hover:bg-secondary"
              >
                Créer un compte
              </Link>
            </Press>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
