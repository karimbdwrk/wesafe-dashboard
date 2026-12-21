"use client";

import { useTransition } from "react";

import { usePathname, useRouter } from "next/navigation";

import { FilterSelect } from "@/components/filter-select";

/**
 * Filtres du catalogue : chaque choix s'applique tout de suite (navigation, rendu serveur).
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

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      <FilterSelect
        label="Formation"
        placeholder="Toutes les formations"
        allLabel="Toutes les formations"
        value={category}
        onChange={(v) => apply({ categorie: v })}
        groups={groups.map((g) => ({
          label: g.label,
          options: g.items.map((c) => ({ value: c.code, label: c.label })),
        }))}
      />
      <FilterSelect
        label="Département"
        placeholder="Toute la France"
        allLabel="Toute la France"
        value={department}
        onChange={(v) => apply({ departement: v })}
        groups={[{ options: departments.map((d) => ({ value: d.code, label: `${d.nom} (${d.code})` })) }]}
      />

      {(category || department) && (
        <button
          type="button"
          onClick={() => apply({ categorie: "", departement: "" })}
          className="h-9 rounded-full px-3 font-medium text-[0.8125rem] text-primary active:opacity-60"
        >
          Effacer
        </button>
      )}

      {pending && <span className="sr-only">Chargement des formations…</span>}
    </div>
  );
}
