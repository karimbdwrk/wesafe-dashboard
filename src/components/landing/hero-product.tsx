"use client";

import { useEffect, useRef, useState } from "react";

import Image from "next/image";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";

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
    <motion.div ref={ref} style={reduce ? undefined : { scale, y }} className="relative mx-auto w-full max-w-5xl">
      {/* Halo sous le produit : ancre le visuel sans cadre */}
      <div
        className="-translate-x-1/2 pointer-events-none absolute bottom-[24%] left-1/2 h-2/5 w-2/3 rounded-full blur-[90px]"
        style={{ backgroundColor: "var(--brand-glow)", opacity: 0.45 }}
        aria-hidden="true"
      />
      <Image
        src="https://hzvbylhdptwgblpdondm.supabase.co/storage/v1/object/public/dashboard-assets/mockup-hero-wesafe.png"
        alt="Le tableau de bord WeSafe sur MacBook et l'application mobile sur iPhone"
        width={1200}
        height={900}
        priority
        sizes="(min-width: 1024px) 1024px, 100vw"
        className="relative h-auto w-full"
      />
    </motion.div>
  );
}
