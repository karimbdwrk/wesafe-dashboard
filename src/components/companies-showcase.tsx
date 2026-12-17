"use client";

import { useState } from "react";

import { FileSignature } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { LandingTabs } from "@/components/landing/landing-tabs";
import { spring } from "@/components/landing/motion/springs";
import { ThemedShot } from "@/components/landing/themed-shot";
import { MacbookFrame } from "@/components/macbook-frame";

import candidatures from "../../media/landing/web-candidatures.png";
import candidaturesDark from "../../media/landing/web-candidatures-dark.png";
import messagerie from "../../media/landing/web-messagerie.png";
import messagerieDark from "../../media/landing/web-messagerie-dark.png";

const SHOTS = {
  candidatures: {
    light: candidatures,
    dark: candidaturesDark,
    alt: "Espace entreprise WeSafe : liste des candidatures et fiche d'un candidat sélectionné",
  },
  messagerie: {
    light: messagerie,
    dark: messagerieDark,
    alt: "Espace entreprise WeSafe : conversation avec un candidat",
  },
};

/** Espace entreprise sur le site : captures Candidatures / Messagerie dans le MacBook. */
export function CompaniesShowcase() {
  const [view, setView] = useState<keyof typeof SHOTS>("candidatures");
  const shot = SHOTS[view];

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative w-full">
        <MacbookFrame tilt={false} className="mx-auto w-full max-w-xl">
          {/* Fondu enchaîné : les deux écrans se superposent pendant la transition */}
          <div id="companies-shot" role="tabpanel" className="relative h-full w-full">
            <AnimatePresence initial={false}>
              <motion.div
                key={view}
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={spring.ui}
              >
                <ThemedShot
                  light={shot.light}
                  dark={shot.dark}
                  alt={shot.alt}
                  sizes="(min-width: 1024px) 576px, 100vw"
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </MacbookFrame>

        {/* Contrat signé : se pose sous l'écran, côté bouton « Générer le contrat » */}
        <div
          className="absolute right-2 -bottom-10 flex items-center gap-3 rounded-2xl border border-border/70 bg-card/90 p-3.5 pr-5 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)] backdrop-blur-xl sm:-right-4"
          aria-hidden="true"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-success/15">
            <FileSignature className="h-4 w-4 text-success" />
          </span>
          <div>
            <p className="font-semibold text-[0.8125rem] text-foreground tracking-[-0.005em]">Contrat signé</p>
            <p className="text-[0.6875rem] text-muted-foreground">Par le candidat et par l&apos;entreprise</p>
          </div>
        </div>
      </div>

      <LandingTabs
        className="mt-10"
        label="Aperçu de l'espace entreprise"
        panelId="companies-shot"
        value={view}
        onChange={(k) => setView(k as keyof typeof SHOTS)}
        options={[
          { key: "candidatures", label: "Candidatures" },
          { key: "messagerie", label: "Messagerie" },
        ]}
      />
    </div>
  );
}
