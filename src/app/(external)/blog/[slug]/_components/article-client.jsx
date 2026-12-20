"use client";

import { useEffect, useState } from "react";

import { Check, Link2, Share } from "lucide-react";
import { MotionConfig, motion, useScroll, useSpring } from "motion/react";

/** Fine barre de progression de lecture, sous l'en-tête du site (suivie au scroll, lissée par spring). */
export function ReadingProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 300, damping: 40, restDelta: 0.001 });
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        aria-hidden="true"
        style={{ scaleX }}
        className="fixed inset-x-0 top-16 z-40 h-0.5 origin-left bg-primary"
      />
    </MotionConfig>
  );
}

/** Partage natif (mobile) ou copie du lien, avec confirmation sur place. */
export function ShareButton({ title }) {
  const [copied, setCopied] = useState(false);
  // Lu après le montage : le rendu serveur ne connaît pas navigator.share
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(Boolean(navigator.share)), []);
  const share = async () => {
    const url = window.location.href;
    if (canShare) {
      try {
        await navigator.share({ title, url });
      } catch {
        /* partage annulé */
      }
      return;
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const Icon = copied ? Check : canShare ? Share : Link2;
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3.5 font-semibold text-[0.8125rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-70"
    >
      <Icon className="size-4" aria-hidden="true" />
      <span aria-live="polite">{copied ? "Lien copié" : "Partager"}</span>
    </button>
  );
}
