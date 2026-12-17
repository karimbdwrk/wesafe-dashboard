import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type MacbookFrameProps = {
  children: ReactNode;
  className?: string;
  tilt?: boolean;
};

/**
 * MacBook Pro dessiné en CSS (aucune image de maquette), vu de face :
 * écran à bords fins avec caméra, liseré d'aluminium, charnière, base plus
 * large que l'écran avec encoche d'ouverture, ombre de contact.
 * Toutes les cotes sont en `cqw` (largeur du conteneur) : les proportions
 * restent celles d'un vrai MacBook quelle que soit la taille.
 * `children` : la capture d'écran, au format 16/10.
 */
export function MacbookFrame({ children, className, tilt = true }: MacbookFrameProps) {
  return (
    <div className={cn("relative", className)} style={{ perspective: 1600 }}>
      {/* Halo de marque derrière l'appareil */}
      <div
        className="-translate-x-1/2 pointer-events-none absolute top-[15%] left-1/2 h-[70%] w-[80%] rounded-full blur-[90px]"
        style={{ backgroundColor: "var(--brand-glow)", opacity: 0.45 }}
        aria-hidden="true"
      />

      <div
        className="relative @container"
        style={{
          transform: tilt ? "rotateX(8deg) rotateY(-10deg) rotateZ(1deg)" : undefined,
          transformStyle: "preserve-3d",
        }}
      >
        {/* Écran : liseré d'aluminium puis dalle noire */}
        <div
          className="relative mx-auto w-[88%] bg-linear-to-b from-zinc-300 to-zinc-400 p-[0.22cqw] shadow-[0_2cqw_5cqw_-2cqw_rgb(0_0_0/0.45)] dark:from-zinc-500 dark:to-zinc-600"
          style={{ borderRadius: "2.4cqw 2.4cqw 0.6cqw 0.6cqw" }}
        >
          <div
            className="relative bg-zinc-950 px-[1.3cqw] pt-[1.9cqw] pb-[1.5cqw]"
            style={{ borderRadius: "2.2cqw 2.2cqw 0.45cqw 0.45cqw" }}
          >
            {/* Caméra */}
            <span
              className="-translate-x-1/2 absolute top-[0.65cqw] left-1/2 rounded-full bg-zinc-800 ring-[0.12cqw] ring-zinc-900"
              style={{ width: "0.6cqw", height: "0.6cqw" }}
              aria-hidden="true"
            >
              <span className="absolute inset-[30%] rounded-full bg-indigo-950/80" />
            </span>

            <div className="relative aspect-[16/10] overflow-hidden rounded-[0.35cqw] bg-background">
              {children}
              {/* Reflet du verre */}
              <div
                className="pointer-events-none absolute inset-0 bg-linear-to-br from-white/[0.07] via-transparent via-40% to-transparent"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* Charnière */}
        <div
          className="mx-auto h-[0.7cqw] w-[86%] bg-linear-to-b from-zinc-800 via-zinc-600 to-zinc-500 dark:from-zinc-900 dark:via-zinc-700 dark:to-zinc-600"
          aria-hidden="true"
        />

        {/* Base : plus large que l'écran, arête claire et encoche d'ouverture */}
        <div
          className="relative h-[1.5cqw] w-full bg-linear-to-b from-zinc-200 via-zinc-300 to-zinc-500 shadow-[inset_0_0.1cqw_0_rgb(255_255_255/0.8)] dark:from-zinc-400 dark:via-zinc-500 dark:to-zinc-700 dark:shadow-[inset_0_0.1cqw_0_rgb(255_255_255/0.35)]"
          style={{ borderRadius: "0.25cqw 0.25cqw 1.6cqw 1.6cqw / 0.25cqw 0.25cqw 1.2cqw 1.2cqw" }}
          aria-hidden="true"
        >
          <div
            className="-translate-x-1/2 absolute top-0 left-1/2 h-[0.55cqw] w-[15%] bg-linear-to-b from-zinc-400 to-zinc-300 dark:from-zinc-600 dark:to-zinc-500"
            style={{ borderRadius: "0 0 0.8cqw 0.8cqw" }}
          />
        </div>

        {/* Ombre de contact sous la base */}
        <div
          className="-translate-x-1/2 pointer-events-none absolute -bottom-[1.2cqw] left-1/2 h-[1.6cqw] w-[92%] rounded-[50%] bg-black/35 blur-[1.2cqw] dark:bg-black/70"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
