"use client";

import { Ban, CircleCheck, Clock, FileText, XCircle } from "lucide-react";

const TONES = {
  success: {
    icon: CircleCheck,
    className:
      "border-green-200 bg-green-50 text-green-900 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-200",
  },
  warning: {
    icon: Clock,
    className:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200",
  },
  danger: {
    icon: XCircle,
    className: "border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200",
  },
  muted: { icon: Ban, className: "border-border bg-muted text-foreground" },
  info: { icon: FileText, className: "border-primary/30 bg-primary/5 text-foreground" },
};

/** Bandeau d'état du centre (voir centerBanner). `action` : bouton optionnel. */
export function CenterBanner({ banner, action }) {
  const tone = TONES[banner.tone] ?? TONES.muted;
  const Icon = tone.icon;
  return (
    <div className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${tone.className}`}>
      <div className="flex flex-1 items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{banner.title}</p>
          <p className="text-sm opacity-90">{banner.message}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

/** Squelette de chargement d'une page centre. */
export function CenterPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
      <div className="h-20 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
