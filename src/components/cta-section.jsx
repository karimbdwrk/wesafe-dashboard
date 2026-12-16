import Link from "next/link";

import { ArrowRight, Mail } from "lucide-react";

import { AmbientBackground } from "@/components/ambient-background";
import { AppStoreBadges } from "@/components/app-store-badges";
import { Reveal } from "@/components/landing/motion/reveal";
import { NewsletterForm } from "@/components/newsletter-form";

/* Fin de page : téléchargement de l'app, inscriptions pro, newsletter. */
export function CtaSection() {
  return (
    <section id="telecharger" className="relative scroll-mt-20 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal y={32} scale={0.98} className="relative overflow-hidden rounded-[28px] border border-border/70 bg-card">
          <AmbientBackground />

          <div className="relative mx-auto max-w-2xl px-8 pt-14 pb-12 text-center md:px-12 md:pt-20">
            <h2 className="text-balance text-title text-foreground">La sécurité privée recrute ici.</h2>
            <p className="mt-4 text-body-lg text-muted-foreground">
              Téléchargez l&apos;application gratuitement. Entreprises et centres de formation, inscrivez-vous aussi
              depuis le site.
            </p>

            <AppStoreBadges height={48} className="mt-8 justify-center" />

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              {[
                { label: "Inscrire mon entreprise", href: "/auth/register?role=pro" },
                { label: "Inscrire mon centre de formation", href: "/auth/register?role=center" },
              ].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm tracking-[-0.005em] hover:underline hover:underline-offset-4"
                >
                  {l.label}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          {/* Newsletter, en pied de carte */}
          <div className="relative border-border/70 border-t bg-secondary/40 px-8 py-10 md:px-12">
            <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                <h3 className="font-semibold text-foreground tracking-[-0.01em]">Restez informé</h3>
              </div>
              <p className="-mt-2 max-w-md text-muted-foreground text-sm">
                Nouvelles offres, nouveautés de l&apos;app et actualité du secteur. Pas de spam.
              </p>
              <NewsletterForm className="w-full" />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
