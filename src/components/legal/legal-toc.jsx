"use client";

import { useEffect, useRef, useState } from "react";

import { ChevronDown } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { spring } from "@/components/landing/motion/springs";
import { cn } from "@/lib/utils";

/** Section en cours de lecture : la dernière dont le haut est passé sous l'en-tête. */
function useCurrentSection(sections) {
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let found = null;
      for (const { id } of sections) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= 160) found = id;
      }
      // Fin de page : la dernière section peut être trop courte pour atteindre le haut
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        found = sections.at(-1)?.id ?? found;
      }
      setCurrent(found);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [sections]);

  return current;
}

function TocLinks({ sections, current, onSelect, className }) {
  return (
    <ul className="flex flex-col">
      {sections.map((s) => (
        <li key={s.id}>
          <a
            href={`#${s.id}`}
            aria-current={current === s.id ? "location" : undefined}
            onClick={onSelect}
            className={cn(
              "flex touch-manipulation items-center rounded-lg outline-none transition-[color,background-color] duration-150 [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/10 active:duration-0",
              current === s.id
                ? "bg-foreground/[0.06] font-medium text-foreground dark:bg-foreground/10"
                : "text-foreground/65 hover:text-foreground",
              className,
            )}
          >
            {s.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Ordinateur : colonne collante, la section lue est surlignée et reste visible dans la liste. */
export function LegalToc({ sections }) {
  const current = useCurrentSection(sections);
  const ref = useRef(null);

  useEffect(() => {
    const box = ref.current;
    const link = current && box?.querySelector(`[href="#${current}"]`);
    if (!link) return;
    const a = link.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (a.top < b.top) box.scrollTop -= b.top - a.top + 12;
    else if (a.bottom > b.bottom) box.scrollTop += a.bottom - b.bottom + 12;
  }, [current]);

  return (
    <nav
      ref={ref}
      aria-label="Sommaire"
      className="sticky top-24 -ml-3 max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain p-0.5 [scrollbar-width:none]"
    >
      <TocLinks sections={sections} current={current} className="min-h-8 px-3 py-1.5 text-[0.8125rem] leading-snug" />
    </nav>
  );
}

/** Mobile : barre collante qui dit où l'on est ; la liste sort de la barre et y retourne. */
export function LegalTocMobile({ sections }) {
  const [open, setOpen] = useState(false);
  const current = useCurrentSection(sections);
  const ref = useRef(null);
  const label = sections.find((s) => s.id === current)?.label ?? "Sommaire";

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <MotionConfig reducedMotion="user" transition={spring.ui}>
      <div ref={ref} className="sticky top-[72px] z-30 mt-6 border-foreground/10 border-y bg-background lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`Sommaire, section actuelle : ${label}`}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-12 w-full touch-manipulation items-center justify-between gap-3 px-6 text-left font-medium text-[0.9375rem] text-foreground outline-none transition-opacity duration-150 [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:opacity-60 active:duration-0"
        >
          <span className="truncate">{label}</span>
          <motion.span animate={{ rotate: open ? 180 : 0 }} transition={spring.snappy} className="shrink-0">
            <ChevronDown className="size-4 text-foreground/60" aria-hidden="true" />
          </motion.span>
        </button>

        <AnimatePresence>
          {open && (
            <motion.nav
              aria-label="Sommaire"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              style={{ transformOrigin: "top center" }}
              className="absolute inset-x-3 top-[calc(100%+0.5rem)] max-h-[60dvh] overflow-y-auto overscroll-contain rounded-[20px] bg-popover p-2 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.35)] ring-1 ring-foreground/10"
            >
              <TocLinks
                sections={sections}
                current={current}
                onSelect={() => setOpen(false)}
                className="min-h-11 px-3 py-2 text-[0.9375rem] leading-snug"
              />
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
