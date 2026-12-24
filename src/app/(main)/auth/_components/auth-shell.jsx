"use client";

import Image from "next/image";
import Link from "next/link";

import { ArrowLeft } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

import { spring } from "@/components/landing/motion/springs";
import { ThemedShot } from "@/components/landing/themed-shot";
import { WesafeLogo } from "@/components/wesafe-logo";

import candidatures from "../../../../../media/landing/web-candidatures.png";
import candidaturesDark from "../../../../../media/landing/web-candidatures-dark.png";
import centre from "../../../../../media/landing/web-centre.png";
import centreDark from "../../../../../media/landing/web-centre-dark.png";

const PANELS = {
  login: {
    eyebrow: "Espace WeSafe",
    title: "Content de vous revoir.",
    text: "Offres, candidatures, contrats et formations : tout est là où vous l'avez laissé.",
    shot: {
      light: candidatures,
      dark: candidaturesDark,
      alt: "Candidatures d'une offre dans l'espace entreprise WeSafe",
    },
  },
  register: {
    eyebrow: "Rejoindre WeSafe",
    title: "Travaillez, recrutez et formez dans la sécurité privée.",
    text: "Candidats, entreprises et centres de formation : votre espace est prêt en quelques minutes, sans engagement.",
    shot: { light: centre, dark: centreDark, alt: "Accueil de l'espace centre de formation WeSafe" },
  },
};

/**
 * Mise en page commune de la connexion et de l'inscription.
 *   • Panneau de marque à gauche (grand écran) : toujours du même côté, pour que
 *     le formulaire ne saute pas d'un bord à l'autre entre /login et /register.
 *     Violet profond + halos, titre, et une vraie capture du produit qui
 *     déborde du panneau.
 *   • Formulaire à droite, centré, avec un pied de page (liens légaux).
 * `variant` : "login" | "register" (contenu du panneau, voir PANELS).
 */
export function AuthShell({ variant, children }) {
  const panel = PANELS[variant];
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh bg-background">
        <BrandPanel {...panel} />

        <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
          {/* Petit écran : le panneau est masqué, on garde le retour et la marque */}
          <header className="flex items-center justify-between px-5 pt-5 lg:hidden">
            <Link
              href="/"
              className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-muted-foreground text-sm transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Accueil
            </Link>
            <Link href="/" aria-label="WeSafe, accueil">
              <WesafeLogo width={96} height={32} className="h-7 w-auto" priority />
            </Link>
          </header>

          <main className="flex flex-1 items-center justify-center px-6 py-12 sm:px-10 lg:py-16">
            <motion.div
              className="w-full max-w-[400px]"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring.reveal}
            >
              {children}
            </motion.div>
          </main>

          <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-6 pb-6 text-muted-foreground text-xs">
            <span>© {new Date().getFullYear()} WeSafe Recruitment</span>
            <Link href="/mentions-legales" className="transition-colors hover:text-foreground">
              Mentions légales
            </Link>
            <Link href="/politique-de-confidentialite" className="transition-colors hover:text-foreground">
              Confidentialité
            </Link>
            <Link href="/contact" className="transition-colors hover:text-foreground">
              Aide
            </Link>
          </footer>
        </div>
      </div>
    </MotionConfig>
  );
}

function BrandPanel({ eyebrow, title, text, shot }) {
  return (
    <aside className="relative m-3 hidden w-[44%] max-w-[640px] shrink-0 flex-col overflow-hidden rounded-[2rem] bg-[#1b1450] text-white lg:flex">
      {/* Matière : dégradé de marque, deux halos et un grain léger */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-linear-to-b from-[#2a1f8a] via-[#1f1766] to-[#140f3d]" />
        <div className="-top-32 -left-24 absolute size-[520px] rounded-full bg-primary opacity-60 blur-[120px]" />
        <div className="-right-32 absolute top-1/3 size-[420px] rounded-full bg-brand-accent opacity-30 blur-[130px]" />
        <div className="absolute inset-0 bg-noise-texture opacity-40 mix-blend-overlay" />
      </div>

      <div className="relative flex items-center justify-between p-8">
        <Link href="/" aria-label="WeSafe, accueil">
          <Image src="/W-fff.svg" alt="" width={40} height={46} className="h-8 w-auto" priority />
        </Link>
        <Link
          href="/"
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 font-medium text-sm text-white/90 ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/15 active:bg-white/20"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Accueil
        </Link>
      </div>

      <div className="relative px-10 pt-6 xl:px-14">
        <p className="font-medium text-[0.8125rem] text-white/60 uppercase tracking-[0.08em]">{eyebrow}</p>
        <p className="mt-3 max-w-[18ch] text-title text-white">{title}</p>
        <p className="mt-4 max-w-[38ch] text-[1.0625rem] text-white/70 leading-relaxed">{text}</p>
      </div>

      {/* Le produit, en vrai : la capture déborde en bas à droite du panneau */}
      <motion.div
        className="relative mt-auto translate-x-10 translate-y-6 pt-12 pl-10 xl:pl-14"
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring.reveal, delay: 0.1 }}
      >
        <div className="relative w-[640px] overflow-hidden rounded-tl-2xl bg-zinc-950 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/15">
          {/* Barre de fenêtre */}
          <div className="flex h-7 items-center gap-1.5 border-white/10 border-b bg-zinc-900 px-3" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
          </div>
          <div className="aspect-[16/10]">
            <ThemedShot light={shot.light} dark={shot.dark} alt={shot.alt} sizes="640px" priority />
          </div>
        </div>
      </motion.div>
    </aside>
  );
}

/** Titre et sous-titre du formulaire (même hiérarchie partout). */
export function AuthHeading({ title, children }) {
  return (
    <div className="space-y-2">
      <h1 className="font-semibold text-[1.75rem] leading-tight tracking-[-0.02em] [font-family:var(--font-heading)]">
        {title}
      </h1>
      {children && <p className="text-[0.9375rem] text-muted-foreground leading-relaxed">{children}</p>}
    </div>
  );
}
