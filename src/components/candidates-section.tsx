import type { StaticImageData } from "next/image";
import Link from "next/link";

import { ArrowRight, BellRing, FileSignature, MessageCircle, QrCode, Sprout, Zap } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { IphoneFrame } from "@/components/iphone-frame";
import { Reveal } from "@/components/landing/motion/reveal";
import { ThemedShot } from "@/components/landing/themed-shot";

import accueil from "../../media/landing/app-accueil.png";
import accueilDark from "../../media/landing/app-accueil-dark.png";
import candidature from "../../media/landing/app-candidature.png";
import candidatureDark from "../../media/landing/app-candidature-dark.png";
import contrat from "../../media/landing/app-contrat.png";
import contratDark from "../../media/landing/app-contrat-dark.png";

const features = [
  {
    icon: Zap,
    title: "Missions Last Minute",
    description: "Repérez les missions urgentes près de chez vous, souvent pour le jour même, et postulez en un geste.",
  },
  {
    icon: QrCode,
    title: "Votre QR code personnel",
    description:
      "Présentez votre profil vérifié au recruteur en un scan, sur le terrain ou en entretien. Il se renouvelle toutes les 30 secondes.",
  },
  {
    icon: MessageCircle,
    title: "Suivi et messagerie",
    description: "Chaque candidature est suivie étape par étape, et vous échangez avec le recruteur depuis l'app.",
  },
  {
    icon: FileSignature,
    title: "Contrat signé sur votre téléphone",
    description: "Le contrat arrive dans l'app : relisez-le et signez-le électroniquement, sans rien imprimer.",
  },
  {
    icon: BellRing,
    title: "Rappels de recyclage",
    description:
      "Votre carte CNAPS, SSIAP ou SST arrive à échéance ? L'app vous prévient et propose des sessions près de chez vous.",
  },
  {
    icon: Sprout,
    title: "Vous débutez ?",
    description:
      "Dites-le à l'inscription : WeSafe vous oriente vers les formations pour obtenir votre première carte professionnelle.",
  },
];

/* ─── Captures de l'app (media/landing) ─── */

function Phone({ light, dark, alt }: { light: StaticImageData; dark: StaticImageData; alt: string }) {
  return (
    <IphoneFrame island={false}>
      <ThemedShot light={light} dark={dark} alt={alt} sizes="240px" />
    </IphoneFrame>
  );
}

export function CandidatesSection() {
  return (
    <section id="candidats" className="relative scroll-mt-20 border-border/60 border-y bg-secondary/30 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-16 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div>
            <Reveal>
              <p className="text-eyebrow text-primary">Agents et candidats</p>
              <h2 className="mt-4 text-title text-foreground">Votre prochain poste, dans votre poche</h2>
              <p className="mt-4 max-w-xl text-body-lg text-muted-foreground">
                Créez votre profil, faites vérifier vos cartes et diplômes une fois pour toutes, puis postulez partout
                en France. Gratuit, pour toujours.
              </p>
            </Reveal>

            <div className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {features.map((item, i) => (
                <Reveal key={item.title} index={i % 2} y={16} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    <item.icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-[1rem] text-foreground text-headline">{item.title}</h3>
                    <p className="mt-1 text-muted-foreground text-sm leading-relaxed">{item.description}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal index={1} className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
              <AppStoreBadges height={44} />
              <Link
                href="/jobs"
                className="inline-flex items-center gap-1.5 font-semibold text-primary text-sm tracking-[-0.005em] hover:underline hover:underline-offset-4"
              >
                Voir les offres
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>

          {/* Trois écrans en éventail : l'accueil devant, la candidature et le contrat derrière */}
          <Reveal index={1} y={32} scale={0.96} className="flex justify-center">
            <div className="relative h-[540px] w-[330px] sm:h-[560px] sm:w-[520px]">
              <div className="absolute top-10 left-0 hidden -rotate-[7deg] opacity-90 sm:block">
                <Phone light={candidature} dark={candidatureDark} alt="Suivi d'une candidature dans l'app WeSafe" />
              </div>
              <div className="absolute top-10 right-0 rotate-[7deg] opacity-90">
                <Phone light={contrat} dark={contratDark} alt="Contrat de travail à signer dans l'app WeSafe" />
              </div>
              <div className="absolute top-0 left-0 z-10 sm:left-1/2 sm:-translate-x-1/2">
                <Phone
                  light={accueil}
                  dark={accueilDark}
                  alt="Accueil de l'app WeSafe : offres recommandées et candidatures"
                />
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
