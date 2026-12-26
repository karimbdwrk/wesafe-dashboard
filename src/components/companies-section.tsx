import Link from "next/link";

import { ArrowRight, BadgeCheck, BarChart3, FileSignature, MessageCircle, QrCode, Zap } from "lucide-react";

import { CompaniesShowcase } from "@/components/companies-showcase";
import { Press } from "@/components/landing/motion/press";
import { Reveal } from "@/components/landing/motion/reveal";
import { Button } from "@/components/ui/button";
import { COMPANY_PLANS } from "@/lib/billing/plans";

/* Formule requise indiquée quand la fonction n'est pas dans l'offre gratuite (règles : lib/company-plans). */
const features = [
  {
    icon: Zap,
    title: "Missions Last Minute",
    description: `Un poste à pourvoir ce soir ? Publiez une mission Last Minute, signalée comme urgente aux agents. Premium inclut ${COMPANY_PLANS.premium.monthlyLastMinuteCredits} crédits par mois.`,
    plan: "Crédits",
  },
  {
    icon: BadgeCheck,
    title: "Des agents vérifiés",
    description:
      "Cartes CNAPS, diplômes et certifications sont contrôlés par l'équipe WeSafe avant d'apparaître comme vérifiés.",
  },
  {
    icon: MessageCircle,
    title: "Candidatures et messagerie",
    description:
      "Sélectionnez ou refusez les candidats, dans l'app ou sur le site ; échangez avec eux par messagerie dès Standard+.",
    plan: "Standard+",
  },
  {
    icon: FileSignature,
    title: "Contrats générés et signés",
    description:
      "Le contrat se remplit avec l'offre et le profil du candidat, puis se signe des deux côtés, tampon compris.",
    plan: "Premium",
  },
  {
    icon: QrCode,
    title: "Scanner et répertoire",
    description:
      "Scannez le QR code d'un agent pour voir son profil vérifié, puis retrouvez-le dans votre répertoire de contacts.",
    plan: "Standard+",
  },
  {
    icon: BarChart3,
    title: "Statistiques",
    description: "Suivez vos offres publiées et les candidatures reçues, période par période.",
  },
];

export function CompaniesSection() {
  return (
    <section id="entreprises" className="relative scroll-mt-20 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-16 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
          <Reveal y={32} scale={0.96} className="relative order-2 lg:order-1">
            <CompaniesShowcase />
          </Reveal>

          <div className="order-1 lg:order-2">
            <Reveal>
              <p className="text-eyebrow text-primary">Entreprises de sécurité</p>
              <h2 className="mt-4 text-title text-foreground">Recrutez des agents vérifiés, sans paperasse</h2>
              <p className="mt-4 max-w-xl text-body-lg text-muted-foreground">
                De l&apos;offre au contrat signé, tout se passe dans l&apos;app et dans votre espace sur wesafeapp.fr.
                Publication gratuite pour commencer.
              </p>
            </Reveal>

            <div className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {features.map((item, i) => (
                <Reveal key={item.title} index={i % 2} y={16} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    <item.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[1rem] text-foreground text-headline">
                      {item.title}
                      {item.plan && (
                        <span className="rounded-full bg-secondary px-2 py-px font-medium text-[0.6875rem] text-muted-foreground tracking-normal">
                          {item.plan}
                        </span>
                      )}
                    </h3>
                    <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{item.description}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal index={1} className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Press lift={2}>
                <Button
                  asChild
                  className="h-12 gap-2 rounded-[16px] bg-linear-to-r from-primary to-brand-secondary px-6 font-semibold text-primary-foreground tracking-[-0.01em] shadow-[0_8px_30px_-8px_var(--brand-glow)] hover:brightness-110"
                >
                  <Link href="/auth/register?role=pro">
                    Inscrire mon entreprise
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </Press>
              <Link
                href="/tarifs"
                className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm tracking-[-0.005em] hover:underline hover:underline-offset-4"
              >
                Voir les formules
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
