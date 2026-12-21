import Link from "next/link";

import { ChevronRight } from "lucide-react";

/** Briques des pages d'atterrissage (/offres/…, /formation/…) : chiffre clé et liste de liens. */

export function Figure({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card px-4 py-3.5">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold text-[1.0625rem] text-foreground tabular-nums tracking-[-0.01em]">{value}</dd>
      {hint && <dd className="mt-0.5 text-[0.75rem] text-muted-foreground">{hint}</dd>}
    </div>
  );
}

export function LinkList({ title, links }) {
  if (!links.length) return null;
  return (
    <div>
      <h3 className="font-semibold text-[0.9375rem] text-foreground">{title}</h3>
      <ul className="mt-3 divide-y divide-border/60 overflow-hidden rounded-[18px] border border-border/70 bg-card">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="group flex items-center justify-between gap-3 px-4 py-3 text-[0.9375rem] outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60"
            >
              <span className="min-w-0 text-foreground">{l.label}</span>
              <span className="flex shrink-0 items-center gap-2 text-[0.8125rem] text-muted-foreground tabular-nums">
                {l.hint}
                <ChevronRight
                  className="size-4 opacity-50 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
