"use client";

import { useEffect, useState } from "react";

import type { StaticImageData } from "next/image";

import { MotionConfig, motion } from "motion/react";

import { IphoneFrame } from "@/components/iphone-frame";
import { LandingTabs } from "@/components/landing/landing-tabs";
import { spring } from "@/components/landing/motion/springs";
import { ThemedShot } from "@/components/landing/themed-shot";

import accueil from "../../media/landing/app-accueil.png";
import accueilDark from "../../media/landing/app-accueil-dark.png";
import candidature from "../../media/landing/app-candidature.png";
import candidatureDark from "../../media/landing/app-candidature-dark.png";
import contrat from "../../media/landing/app-contrat.png";
import contratDark from "../../media/landing/app-contrat-dark.png";
import lastMinute from "../../media/landing/app-offre-last-minute.png";
import lastMinuteDark from "../../media/landing/app-offre-last-minute-dark.png";
import qrCode from "../../media/landing/app-qr-code.png";
import qrCodeDark from "../../media/landing/app-qr-code-dark.png";

type Screen = { key: string; label: string; light: StaticImageData; dark: StaticImageData; alt: string };

const SCREENS: Screen[] = [
  {
    key: "accueil",
    label: "Accueil",
    light: accueil,
    dark: accueilDark,
    alt: "Accueil de l'app WeSafe : offres recommandées et candidatures",
  },
  {
    key: "last-minute",
    label: "Last Minute",
    light: lastMinute,
    dark: lastMinuteDark,
    alt: "Missions Last Minute dans l'app WeSafe : offres urgentes près de chez soi",
  },
  {
    key: "qr-code",
    label: "QR code",
    light: qrCode,
    dark: qrCodeDark,
    alt: "QR code personnel de l'agent dans l'app WeSafe, renouvelé toutes les 30 secondes",
  },
  {
    key: "candidature",
    label: "Candidature",
    light: candidature,
    dark: candidatureDark,
    alt: "Suivi d'une candidature dans l'app WeSafe",
  },
  {
    key: "contrat",
    label: "Contrat",
    light: contrat,
    dark: contratDark,
    alt: "Contrat de travail à signer dans l'app WeSafe",
  },
];

const COUNT = SCREENS.length;

/** Écart (-2…2) entre un écran et l'écran actif, en boucle. */
function offsetOf(index: number, active: number) {
  return ((index - active + COUNT + 2) % COUNT) - 2;
}

/** Décalage latéral des écrans voisins : ils dépassent moins sur mobile. */
function useSideOffset() {
  const [side, setSide] = useState(140);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setSide(mq.matches ? 140 : 48);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return side;
}

/**
 * Captures de l'app en carrousel : l'écran actif devant, ses deux voisins
 * inclinés derrière. Onglets, clic sur un voisin ou glissement latéral.
 */
export function CandidatesShowcase() {
  const [active, setActive] = useState(0);
  const side = useSideOffset();
  const go = (step: number) => setActive((a) => (a + step + COUNT) % COUNT);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col items-center gap-8">
        <motion.div
          id="candidates-shot"
          role="tabpanel"
          aria-label={SCREENS[active].label}
          className="relative h-[540px] w-full max-w-[520px] touch-pan-y select-none"
          onPanEnd={(_, info) => {
            if (info.offset.x < -40 || info.velocity.x < -400) go(1);
            else if (info.offset.x > 40 || info.velocity.x > 400) go(-1);
          }}
        >
          {SCREENS.map((s, i) => {
            const d = offsetOf(i, active);
            const front = d === 0;
            const visible = Math.abs(d) <= 1;
            return (
              <motion.div
                key={s.key}
                className="absolute top-0 left-1/2 -ml-[120px]"
                initial={false}
                animate={{
                  x: d * side * (visible ? 1 : 1.4),
                  y: front ? 0 : 40,
                  rotate: d * 7,
                  scale: front ? 1 : 0.92,
                  opacity: front ? 1 : visible ? 0.9 : 0,
                }}
                transition={spring.ui}
                style={{ zIndex: 10 - Math.abs(d), pointerEvents: visible ? "auto" : "none" }}
                aria-hidden={!front}
                onClick={visible && !front ? () => setActive(i) : undefined}
              >
                <div className={visible && !front ? "cursor-pointer" : undefined}>
                  <IphoneFrame island={false}>
                    <ThemedShot light={s.light} dark={s.dark} alt={s.alt} sizes="240px" />
                  </IphoneFrame>
                </div>
              </motion.div>
            );
          })}
        </motion.div>

        <LandingTabs
          className="relative z-20"
          label="Écrans de l'application"
          panelId="candidates-shot"
          value={SCREENS[active].key}
          onChange={(k) => setActive(SCREENS.findIndex((s) => s.key === k))}
          options={SCREENS.map(({ key, label }) => ({ key, label }))}
        />
      </div>
    </MotionConfig>
  );
}
