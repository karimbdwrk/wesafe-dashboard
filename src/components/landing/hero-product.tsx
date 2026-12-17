"use client";

import { useEffect, useRef, useState } from "react";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";

import { ThemedShot } from "@/components/landing/themed-shot";

import hero from "../../../media/landing/hero.png";
import heroDark from "../../../media/landing/hero-dark.png";

/**
 * Visuel produit du hero : il se pose pendant le scroll (léger zoom + montée),
 * lié 1:1 à la position de la page — pas d'animation scénarisée.
 * Lissé par un spring critique pour absorber les à-coups de la molette.
 */
export function HeroProduct() {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  // Préférence appliquée après l'hydratation : le serveur ne la connaît pas (sinon styles différents)
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const reduce = mounted && prefersReduced;

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.35"] });
  const progress = useSpring(scrollYProgress, { bounce: 0, visualDuration: 0.25 });
  const scale = useTransform(progress, [0, 1], [0.92, 1]);
  const y = useTransform(progress, [0, 1], [40, 0]);

  return (
    // Fusion : le fond opaque des visuels (blanc / noir) disparaît dans celui de la page
    <motion.div
      ref={ref}
      style={reduce ? undefined : { scale, y }}
      className="relative mx-auto w-full max-w-5xl mix-blend-multiply dark:mix-blend-lighten"
    >
      <ThemedShot
        light={hero}
        dark={heroDark}
        alt="L'espace entreprise WeSafe sur MacBook et l'application mobile sur iPhone"
        priority
        sizes="(min-width: 1024px) 1024px, 100vw"
        className="h-auto"
      />
    </motion.div>
  );
}
