import Link from "next/link";

import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Download,
  FileSignature,
  GraduationCap,
  Smartphone,
  Users,
} from "lucide-react";

import { AmbientBackground } from "@/components/ambient-background";
import { HeroProduct } from "@/components/landing/hero-product";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { Button } from "@/components/ui/button";

/* Les trois publics : chaque pastille mène à la section qui lui parle. */
const audiences = [
  { label: "Agent", href: "#candidats", icon: Users },
  { label: "Entreprise", href: "#entreprises", icon: Briefcase },
  { label: "Centre de formation", href: "#formation", icon: GraduationCap },
];

/* Des faits vérifiables plutôt que des chiffres. */
const proofs = [
  { icon: BadgeCheck, label: "Profils et documents vérifiés par WeSafe" },
  { icon: FileSignature, label: "Contrats signés en ligne" },
  { icon: Users, label: "Gratuit pour les candidats" },
  { icon: Smartphone, label: "iPhone et Android" },
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-28 pb-4 md:pt-36 md:pb-8">
      <AmbientBackground variant="hero" />

      <div className="relative mx-auto max-w-7xl px-6">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Titre visible dès le premier rendu (LCP) : seul le déplacement s'anime */}
          <Reveal fade={false} y={12} className="flex flex-col items-center">
            <Link
              href="/formations"
              className="group mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/70 py-1.5 pr-3 pl-1.5 font-medium text-[0.8125rem] text-muted-foreground tracking-[0.005em] backdrop-blur-md transition-colors hover:text-foreground"
            >
              <span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-[0.6875rem] text-primary-foreground">
                Nouveau
              </span>
              Les formations arrivent sur WeSafe
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>

            <h1 className="text-display text-foreground">
              La{" "}
              <span className="bg-linear-to-r from-primary via-brand-secondary to-brand-accent bg-clip-text text-transparent">
                sécurité privée
              </span>
              <br className="hidden sm:block" /> recrute ici.
            </h1>
          </Reveal>

          <Reveal index={1}>
            <p className="mt-6 max-w-2xl text-body-lg text-muted-foreground">
              Offres d&apos;emploi, missions Last Minute, contrats signés en ligne et formations. Pour les agents, les
              entreprises de sécurité et les centres de formation.
            </p>
          </Reveal>

          <Reveal index={2} className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
            <Press lift={2}>
              <Button
                asChild
                className="h-[52px] gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-8 font-semibold text-base text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] transition-[box-shadow,filter] hover:shadow-[0_12px_36px_-6px_var(--brand-glow)] hover:brightness-110"
              >
                <Link href="#telecharger">
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Télécharger l&apos;app
                </Link>
              </Button>
            </Press>
            <Press lift={2}>
              <Button
                asChild
                variant="outline"
                className="h-[52px] gap-2 rounded-[16px] border-border bg-background/50 px-8 font-semibold text-base text-foreground tracking-[-0.01em] backdrop-blur-md hover:bg-secondary"
              >
                <Link href="/auth/register?role=pro">
                  Je recrute
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </Press>
          </Reveal>

          {/* Aiguillage par public */}
          <Reveal index={3} className="mt-6">
            <nav aria-label="Choisir votre profil" className="flex flex-wrap items-center justify-center gap-1">
              <span className="mr-1 text-muted-foreground/80 text-sm">Vous êtes</span>
              {audiences.map((a) => (
                <Press key={a.href} scale={0.96}>
                  <Link
                    href={a.href}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 font-medium text-muted-foreground text-sm transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <a.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                    {a.label}
                  </Link>
                </Press>
              ))}
            </nav>
          </Reveal>
        </div>

        {/* Le produit est le héros : pleine largeur sous le texte, il se pose au scroll */}
        <div className="-mt-[2%] -mb-[2%]">
          <HeroProduct />
        </div>

        {/* Bandeau de confiance */}
        <Reveal className="mx-auto mt-6 max-w-5xl">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-4 border-border/70 border-y py-6 md:grid-cols-4">
            {proofs.map((p) => (
              <li
                key={p.label}
                className="flex items-center justify-center gap-2.5 text-center text-[0.875rem] text-muted-foreground leading-snug md:justify-start md:text-left"
              >
                <p.icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-primary" aria-hidden="true" />
                {p.label}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
