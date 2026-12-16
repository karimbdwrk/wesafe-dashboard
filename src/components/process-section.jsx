"use client";

import { useState } from "react";

import {
  BadgeCheck,
  Briefcase,
  FileSignature,
  Megaphone,
  MessageCircle,
  Search,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { LandingTabs } from "@/components/landing/landing-tabs";
import { Reveal } from "@/components/landing/motion/reveal";
import { spring } from "@/components/landing/motion/springs";

const PATHS = {
  candidate: [
    {
      icon: UserPlus,
      title: "Créez votre profil",
      description: "Identité, expérience, permis : quelques minutes suffisent. Gratuit.",
    },
    {
      icon: BadgeCheck,
      title: "Faites vérifier vos documents",
      description: "Carte CNAPS, diplômes et certifications sont contrôlés une fois par l'équipe WeSafe.",
    },
    {
      icon: Search,
      title: "Postulez",
      description: "Offres classiques ou missions Last Minute : suivez chaque candidature en temps réel.",
    },
    {
      icon: FileSignature,
      title: "Signez et prenez votre poste",
      description: "Le contrat arrive dans l'app, vous le signez électroniquement.",
    },
  ],
  company: [
    {
      icon: ShieldCheck,
      title: "Créez votre compte",
      description: "SIRET et extrait K-BIS : WeSafe valide votre entreprise avant la première offre.",
    },
    {
      icon: Megaphone,
      title: "Publiez une offre",
      description: "Classique ou Last Minute, avec les cartes, diplômes et permis exigés.",
    },
    {
      icon: MessageCircle,
      title: "Choisissez vos agents",
      description: "Profils vérifiés, sélection en un clic, échanges par messagerie.",
    },
    {
      icon: Briefcase,
      title: "Signez le contrat",
      description: "Généré à partir de l'offre et du profil, signé des deux côtés en ligne.",
    },
  ],
};

export function ProcessSection() {
  const [path, setPath] = useState("candidate");
  const reduce = useReducedMotion();
  const steps = PATHS[path];

  return (
    <section id="comment-ca-marche" className="relative scroll-mt-20 py-20 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <p className="text-eyebrow text-primary">Comment ça marche</p>
          <h2 className="mt-4 text-title text-foreground">Du profil au contrat, en 4 étapes</h2>
          <LandingTabs
            className="mt-8"
            label="Parcours"
            panelId="process-steps"
            value={path}
            onChange={setPath}
            options={[
              { key: "candidate", label: "Je cherche un poste" },
              { key: "company", label: "Je recrute" },
            ]}
          />
        </Reveal>

        <div id="process-steps" role="tabpanel" className="relative mt-14">
          {/* Fil qui relie les étapes */}
          <div
            className="absolute top-7 right-[12.5%] left-[12.5%] hidden h-px bg-border lg:block"
            aria-hidden="true"
          />

          <ol className="snap-rail -mx-6 gap-4 px-6 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-8 sm:overflow-visible sm:px-0 sm:pb-0 sm:mask-none lg:grid-cols-4">
            <AnimatePresence mode="popLayout" initial={false}>
              {steps.map((step, i) => (
                <motion.li
                  key={`${path}-${step.title}`}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ ...spring.ui, delay: reduce ? 0 : i * 0.04 }}
                  className="relative w-[78%] shrink-0 text-center sm:w-auto"
                >
                  <div className="relative mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
                    <step.icon className="h-6 w-6 text-primary" aria-hidden="true" />
                    <span className="-top-2 -right-2 absolute flex h-6 w-6 items-center justify-center rounded-full bg-linear-to-br from-primary to-brand-secondary font-bold text-[0.6875rem] text-primary-foreground tabular-nums">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="text-foreground text-headline">{step.title}</h3>
                  <p className="mx-auto mt-3 max-w-xs text-muted-foreground leading-relaxed">{step.description}</p>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </div>
      </div>
    </section>
  );
}
