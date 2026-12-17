"use client";

import { useEffect, useState } from "react";

/**
 * Heure courante, rafraîchie au changement de minute (pas de minuterie à la seconde).
 * `null` au premier rendu : évite un écart entre le rendu serveur et le navigateur.
 */
export function useNow() {
  const [now, setNow] = useState(null);

  useEffect(() => {
    let timer;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    tick();
    // Onglet mis en veille puis rouvert : on se recale tout de suite
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return now;
}

const DATE = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const TIME = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** « Jeudi 17 décembre · 14:32 » */
export function LiveDateTime({ now }) {
  if (!now) return <span className="inline-block h-4 w-44 animate-pulse rounded bg-muted align-middle" />;
  const date = DATE.format(now);
  return (
    <time dateTime={now.toISOString()} className="whitespace-nowrap">
      {date.charAt(0).toUpperCase() + date.slice(1)}
      <span className="px-1.5 text-muted-foreground/60" aria-hidden="true">
        ·
      </span>
      <span className="font-medium text-foreground/80 tabular-nums">{TIME.format(now)}</span>
    </time>
  );
}
