"use client";

import { useId } from "react";

import { MotionConfig, motion } from "motion/react";

import { cn } from "@/lib/utils";

import { spring } from "./motion/springs";

type Option = { key: string; label: string };

type LandingTabsProps = {
  value: string;
  onChange: (key: string) => void;
  options: Option[];
  label: string;
  /** id du panneau contrôlé (aria-controls). */
  panelId?: string;
  className?: string;
};

/**
 * Contrôle segmenté de la landing : pastille qui glisse sous l'onglet actif
 * (layoutId, spring critique), sélection dès l'appui.
 */
export function LandingTabs({ value, onChange, options, label, panelId, className }: LandingTabsProps) {
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <div
        role="tablist"
        aria-label={label}
        className={cn(
          "inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-border/70 bg-secondary/70 p-1 backdrop-blur-md",
          className,
        )}
      >
        {options.map((o) => {
          const active = o.key === value;
          return (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={panelId}
              onPointerDown={() => onChange(o.key)}
              onClick={() => onChange(o.key)}
              className={cn(
                "relative shrink-0 rounded-full px-4 py-2 font-medium text-[0.9375rem] tracking-[-0.01em] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 [-webkit-tap-highlight-color:transparent] sm:px-5",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active && (
                <motion.span
                  layoutId={`landing-tabs-${id}`}
                  transition={spring.ui}
                  className="absolute inset-0 rounded-full bg-background shadow-sm ring-1 ring-black/5 dark:bg-accent dark:ring-white/10"
                  aria-hidden="true"
                />
              )}
              <span className="relative">{o.label}</span>
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}
