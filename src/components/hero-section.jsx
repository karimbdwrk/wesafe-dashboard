import Link from "next/link";

import { ArrowRight } from "lucide-react";

import { AmbientBackground } from "@/components/ambient-background";
import { HeroProduct } from "@/components/landing/hero-product";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { Button } from "@/components/ui/button";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-28 pb-4 md:pt-36 md:pb-8">
      <AmbientBackground variant="hero" />

      <div className="relative mx-auto max-w-7xl px-6">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Titre visible dès le premier rendu (LCP) : seul le déplacement s'anime */}
          <Reveal fade={false} y={12} className="flex flex-col items-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/70 px-4 py-1.5 font-medium text-[0.8125rem] text-muted-foreground tracking-[0.005em] backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-primary" />
              Disponible sur App Store & Play Store
            </div>

            <h1 className="text-display text-foreground">
              Le recrutement en{" "}
              <span className="bg-linear-to-r from-primary via-brand-secondary to-brand-accent bg-clip-text text-transparent">
                sécurité
              </span>
              , réinventé.
            </h1>
          </Reveal>

          <Reveal index={1}>
            <p className="mt-6 max-w-xl text-body-lg text-muted-foreground">
              Trouvez les meilleurs agents de sécurité ou décrochez votre prochain poste en quelques clics. Offres
              classiques, missions last minute et contrats générés automatiquement.
            </p>
          </Reveal>

          <Reveal index={2} className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
            <Press lift={2}>
              <Button
                asChild
                className="h-[52px] gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-8 font-semibold text-base text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] transition-[box-shadow,filter] hover:shadow-[0_12px_36px_-6px_var(--brand-glow)] hover:brightness-110"
              >
                <Link href="/auth/register">
                  Commencer gratuitement
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </Press>
            <Press lift={2}>
              <Button
                asChild
                variant="outline"
                className="h-[52px] rounded-[16px] border-border bg-background/50 px-8 font-semibold text-base text-foreground tracking-[-0.01em] backdrop-blur-md hover:bg-secondary"
              >
                <Link href="#comment-ca-marche">Comment ça marche</Link>
              </Button>
            </Press>
          </Reveal>
        </div>

        {/* Le produit est le héros : pleine largeur sous le texte, il se pose au scroll */}
        <div className="-mt-[4%] -mb-[2%]">
          <HeroProduct />
        </div>
      </div>
    </section>
  );
}
