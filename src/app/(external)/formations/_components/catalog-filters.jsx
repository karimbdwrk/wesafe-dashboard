"use client";

import { useTransition } from "react";

import { usePathname, useRouter } from "next/navigation";

import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Filtres du catalogue : chaque choix s'applique tout de suite (navigation, rendu serveur).
 * Sans JavaScript, le formulaire GET et son bouton prennent le relais.
 */
export function CatalogFilters({ groups, departments, category, department }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const apply = (next) => {
    const params = new URLSearchParams();
    const merged = { categorie: category, departement: department, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const categoryLabel = groups.flatMap((g) => g.items).find((c) => c.code === category)?.label;
  const departmentLabel = departments.find((d) => d.code === department);

  return (
    <form
      method="get"
      action="/formations"
      className="flex flex-wrap items-center gap-2"
      data-pending={pending || undefined}
    >
      <Pill active={Boolean(category)} label={categoryLabel ?? "Toutes les formations"}>
        <select
          name="categorie"
          aria-label="Formation"
          value={category}
          onChange={(e) => apply({ categorie: e.target.value })}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          <option value="">Toutes les formations</option>
          {groups.map((g) => (
            <optgroup key={g.code} label={g.label}>
              {g.items.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Pill>

      <Pill
        active={Boolean(department)}
        label={departmentLabel ? `${departmentLabel.nom} (${departmentLabel.code})` : "Toute la France"}
      >
        <select
          name="departement"
          aria-label="Département"
          value={department}
          onChange={(e) => apply({ departement: e.target.value })}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          <option value="">Toute la France</option>
          {departments.map((d) => (
            <option key={d.code} value={d.code}>
              {d.code} — {d.nom}
            </option>
          ))}
        </select>
      </Pill>

      {(category || department) && (
        <button
          type="button"
          onClick={() => apply({ categorie: "", departement: "" })}
          className="h-9 rounded-full px-3 font-medium text-[0.8125rem] text-primary active:opacity-60"
        >
          Effacer
        </button>
      )}

      <noscript>
        <button type="submit" className="h-9 rounded-full bg-muted px-4 font-semibold text-[0.8125rem]">
          Rechercher
        </button>
      </noscript>

      {pending && <span className="sr-only">Chargement des formations…</span>}
    </form>
  );
}

function Pill({ active, label, children }) {
  return (
    <div
      className={cn(
        "relative flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3.5 font-semibold text-[0.8125rem] transition-colors",
        active ? "border-primary/30 bg-primary/10 text-primary" : "border-border text-foreground hover:bg-muted/60",
      )}
    >
      <span className="truncate">{label}</span>
      <ChevronDown className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
      {children}
    </div>
  );
}
