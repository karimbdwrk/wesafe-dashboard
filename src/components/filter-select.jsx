"use client";

import { RefreshCw } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/* Radix refuse une option de valeur vide : « tout » a sa propre valeur, traduite en "" pour l'appelant. */
const ALL = "__all__";

/**
 * Filtre en pastille des pages publiques (offres, formations), sur le Select shadcn.
 * `groups` : [{ label?, options: [{ value, label, hint? }] }] ; `placeholder` : texte de
 * la pastille sans choix ; `allLabel` : option qui retire le filtre.
 */
export function FilterSelect({ label, placeholder, allLabel, value, onChange, groups, className }) {
  const current = groups.flatMap((g) => g.options).find((o) => o.value === value);

  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
      <SelectTrigger
        aria-label={`${label} : ${current?.label ?? allLabel}`}
        className={cn(
          "max-w-full shrink-0 touch-manipulation gap-1.5 rounded-full px-3.5 font-semibold text-[0.8125rem] shadow-none transition-[color,background-color,border-color] duration-150 [-webkit-tap-highlight-color:transparent] active:opacity-70 [&_svg]:size-3.5",
          value
            ? "border-primary/30 bg-primary/10 text-primary dark:border-primary/30 dark:bg-primary/10 dark:hover:bg-primary/15 [&_svg]:text-primary"
            : "border-border text-foreground hover:bg-muted/60 dark:bg-transparent dark:hover:bg-muted/60 [&_svg]:text-foreground",
          className,
        )}
      >
        <SelectValue asChild>
          <span className="block! min-w-0 truncate">{current?.label ?? placeholder}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        sideOffset={4}
        collisionPadding={12}
        className="max-h-[min(22rem,var(--radix-select-content-available-height))] max-w-[calc(100vw-1.5rem)] rounded-2xl border-foreground/10 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.3)]"
      >
        <SelectItem value={ALL} className={ITEM}>
          {allLabel}
        </SelectItem>
        {groups.map((g) => (
          <SelectGroup key={g.label ?? "options"}>
            {g.label && <SelectLabel className="px-2.5 pt-3 pb-1 font-semibold">{g.label}</SelectLabel>}
            {g.options.map((o) => (
              <SelectItem key={o.value} value={o.value} className={ITEM}>
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="shrink-0">{o.label}</span>
                  {o.hint && <span className="truncate text-[0.8125rem] text-foreground/60">{o.hint}</span>}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

const ITEM = "min-h-9 rounded-xl pl-2.5 max-md:min-h-11";

/** Effacer les filtres : toujours affiché (la barre ne bouge pas), désactivé quand il n'y a rien à effacer. */
export function ResetFiltersButton({ disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label="Effacer les filtres"
      title="Effacer les filtres"
      className="flex size-9 shrink-0 touch-manipulation items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary outline-none transition-[color,background-color,border-color,opacity,scale] duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-primary/20 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-90 active:duration-0 disabled:pointer-events-none disabled:border-border disabled:bg-transparent disabled:text-foreground disabled:opacity-40 motion-reduce:active:scale-100"
    >
      <RefreshCw className="size-4" aria-hidden="true" />
    </button>
  );
}
