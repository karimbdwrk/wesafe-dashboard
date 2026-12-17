"use client";

import { useState } from "react";

import { Check, FileText } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { LandingTabs } from "@/components/landing/landing-tabs";
import { spring } from "@/components/landing/motion/springs";
import { ThemedShot } from "@/components/landing/themed-shot";
import { MacbookFrame } from "@/components/macbook-frame";
import { cn } from "@/lib/utils";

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

const contractLines = [
  { id: "parties", width: "w-full" },
  { id: "poste", width: "w-11/12" },
  { id: "duree", width: "w-4/5" },
  { id: "remuneration", width: "w-full" },
  { id: "clauses", width: "w-2/3" },
];

/** Contrat signé, avec un paraphe manuscrit qui se trace à l'apparition. */
function ContractCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "w-60 rounded-2xl border border-border/70 bg-card/95 p-4 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)] backdrop-blur-xl",
        className,
      )}
      aria-hidden="true"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-[0.8125rem] text-foreground tracking-[-0.005em]">Contrat de travail · CDD</p>
          <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">Agent de sécurité · Paris 8e</p>
        </div>
        <FileText className="h-4 w-4 shrink-0 text-primary" />
      </div>

      <div className="mt-3.5 space-y-2">
        {contractLines.map((line) => (
          <div key={line.id} className={cn("h-1.5 rounded-full bg-foreground/[0.07]", line.width)} />
        ))}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3 border-border/70 border-t pt-3">
        <div>
          <p className="text-[0.625rem] text-muted-foreground uppercase tracking-[0.06em]">Signature</p>
          {/* Paraphe manuscrit stylisé : aucun nom, juste un tracé */}
          <svg viewBox="0 0 120 36" className="mt-1 h-8 w-28 text-foreground/75" fill="none" aria-hidden="true">
            <motion.path
              d="M4 26c6-10 10-18 14-18s-2 20 3 20 8-16 12-16-1 14 4 14 6-10 10-10 1 9 5 9 9-12 15-12c4 0-3 10 1 10 5 0 9-6 14-6 4 0 6 3 10 3 6 0 11-4 18-6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, amount: 1 }}
              transition={{ duration: 1.1, ease: "easeInOut", delay: 0.3 }}
            />
            <motion.path
              d="M30 31c18-2 40-3 62-2"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, amount: 1 }}
              transition={{ duration: 0.35, ease: "easeOut", delay: 1.4 }}
            />
          </svg>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 font-semibold text-[0.6875rem] text-emerald-600 dark:text-emerald-400">
          <Check className="h-3 w-3" />
          Signé
        </span>
      </div>
    </div>
  );
}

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

        {/* Contrat signé : se pose sur le coin de l'écran, côté bouton « Générer le contrat » */}
        <MotionConfig reducedMotion="user">
          <ContractCard className="absolute -right-1 -bottom-16 origin-bottom-right scale-[0.66] sm:-right-8 sm:-bottom-14 sm:scale-90" />
        </MotionConfig>
      </div>

      <LandingTabs
        className="mt-16"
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
