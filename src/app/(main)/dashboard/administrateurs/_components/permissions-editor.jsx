"use client";

import { Fragment } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { ACTIONS, MODULES, normalizePermissions, PRESETS } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

/**
 * Grille des droits d'un admin : une ligne par rubrique, une case par action
 * (Voir, Valider, Modifier, Supprimer ; « — » quand l'action n'existe pas).
 * Cocher une action coche aussi « Voir » ; décocher « Voir » vide la ligne.
 */

const GROUPS = [...new Set(MODULES.map((m) => m.group))];

function samePermissions(a, b) {
  return JSON.stringify(normalizePermissions(a)) === JSON.stringify(normalizePermissions(b));
}

export function PermissionsEditor({ value, onChange, disabled }) {
  const perms = normalizePermissions(value);

  function toggle(module, action, checked) {
    const current = new Set(perms[module.key] ?? []);
    if (action === "read" && !checked) current.clear();
    else if (checked) {
      current.add(action);
      current.add("read");
    } else current.delete(action);
    onChange(normalizePermissions({ ...perms, [module.key]: [...current] }));
  }

  function toggleColumn(action, checked) {
    const next = { ...perms };
    for (const m of MODULES) {
      if (!m.actions.includes(action)) continue;
      const current = new Set(next[m.key] ?? []);
      if (action === "read" && !checked) current.clear();
      else if (checked) {
        current.add(action);
        current.add("read");
      } else current.delete(action);
      next[m.key] = [...current];
    }
    onChange(normalizePermissions(next));
  }

  const columnState = (action) => {
    const relevant = MODULES.filter((m) => m.actions.includes(action));
    const on = relevant.filter((m) => perms[m.key]?.includes(action)).length;
    return on === 0 ? false : on === relevant.length ? true : "indeterminate";
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-muted-foreground text-xs">Modèles :</span>
        {PRESETS.map((p) => {
          const preset = p.build();
          const active = samePermissions(preset, perms);
          return (
            <button
              key={p.key}
              type="button"
              disabled={disabled}
              onClick={() => onChange(normalizePermissions(preset))}
              aria-pressed={active}
              className={cn(
                "rounded-full border px-2.5 py-1 font-medium text-xs transition-colors active:opacity-70 disabled:opacity-50",
                active
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          );
        })}
        <button
          type="button"
          disabled={disabled || Object.keys(perms).length === 0}
          onClick={() => onChange({})}
          className="rounded-full px-2.5 py-1 font-medium text-muted-foreground text-xs hover:text-foreground disabled:opacity-40"
        >
          Tout décocher
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/70">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground text-xs">
                Rubrique
              </th>
              {ACTIONS.map((a) => (
                <th key={a.key} scope="col" className="w-[4.5rem] px-1 py-2 font-medium text-muted-foreground text-xs">
                  <span className="flex flex-col items-center gap-1.5">
                    {a.label}
                    <Checkbox
                      checked={columnState(a.key)}
                      onCheckedChange={(c) => toggleColumn(a.key, c === true)}
                      disabled={disabled}
                      aria-label={`${a.label} : toutes les rubriques`}
                    />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((group) => (
              <Fragment key={group}>
                <tr>
                  <th
                    colSpan={ACTIONS.length + 1}
                    scope="colgroup"
                    className="border-border/60 border-t bg-muted/20 px-3 pt-2.5 pb-1 text-left font-semibold text-[0.6875rem] text-muted-foreground uppercase tracking-wide"
                  >
                    {group}
                  </th>
                </tr>
                {MODULES.filter((m) => m.group === group).map((m) => (
                  <tr key={m.key} className="border-border/50 border-t">
                    <th scope="row" className="px-3 py-2 text-left font-normal">
                      <span className="block font-medium">{m.label}</span>
                      <span className="block text-muted-foreground text-xs">
                        {(perms[m.key] ?? [])
                          .filter((a) => a !== "read")
                          .map((a) => m.hints[a])
                          .join(" · ") || (perms[m.key] ? m.hints.read : "Aucun accès")}
                      </span>
                    </th>
                    {ACTIONS.map((a) => (
                      <td key={a.key} className="px-1 py-2 text-center">
                        {m.actions.includes(a.key) ? (
                          <Checkbox
                            checked={!!perms[m.key]?.includes(a.key)}
                            onCheckedChange={(c) => toggle(m, a.key, c === true)}
                            disabled={disabled}
                            aria-label={`${a.label} — ${m.label}`}
                            title={m.hints[a.key]}
                            className="align-middle"
                          />
                        ) : (
                          <span className="text-muted-foreground/40" aria-hidden="true">
                            —
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
