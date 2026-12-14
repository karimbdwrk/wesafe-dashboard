"use client";

import { Smartphone } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";

/** Rappel : certaines actions (postuler, messagerie, signature, documents) se font dans l'app. */
export function AppOnlyNote({ title = "Dans l'app WeSafe", children }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 border-dashed bg-muted/30 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
          <Smartphone className="size-[1.125rem]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-medium text-[0.9375rem]">{title}</p>
          <p className="mt-0.5 text-muted-foreground text-sm leading-relaxed">{children}</p>
        </div>
      </div>
      <AppStoreBadges height={36} className="shrink-0" />
    </div>
  );
}
