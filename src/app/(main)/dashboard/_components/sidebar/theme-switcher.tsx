"use client";

import { Moon, Sun } from "lucide-react";

import { persistPreference } from "@/lib/preferences/preferences-storage";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

const THEME_CYCLE = ["light", "dark"] as const;

/** Bascule clair / sombre : le soleil et la lune se relaient en pivotant (fondu seul si mouvement réduit). */
export function ThemeSwitcher() {
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);

  const cycleTheme = () => {
    const currentIndex = THEME_CYCLE.indexOf(themeMode as (typeof THEME_CYCLE)[number]);
    const nextTheme = THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length];

    setThemeMode(nextTheme);
    persistPreference("theme_mode", nextTheme);
  };

  const icon =
    "absolute size-[18px] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transform-none!";

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label="Basculer entre le thème clair et le thème sombre"
      className="relative inline-flex size-9 items-center justify-center rounded-full text-foreground/80 outline-none transition-[background-color,color,transform] duration-100 [-webkit-tap-highlight-color:transparent] hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.92] active:bg-foreground/10 motion-reduce:active:scale-100"
    >
      {/* Thème sombre : le soleil propose de repasser en clair */}
      <Sun
        strokeWidth={1.75}
        aria-hidden="true"
        className={`${icon} rotate-90 scale-50 opacity-0 dark:rotate-0 dark:scale-100 dark:opacity-100`}
      />
      <Moon
        strokeWidth={1.75}
        aria-hidden="true"
        className={`${icon} rotate-0 scale-100 opacity-100 dark:-rotate-90 dark:scale-50 dark:opacity-0`}
      />
    </button>
  );
}
