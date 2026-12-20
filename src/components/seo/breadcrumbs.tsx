import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbList, type Crumb } from "@/lib/seo/jsonld";
import { cn } from "@/lib/utils";

/**
 * Fil d'Ariane des pages publiques : affiché et décrit en BreadcrumbList à
 * partir des mêmes étapes (la dernière = la page courante, non cliquable).
 */
export function Breadcrumbs({ items, className }: { items: readonly Crumb[]; className?: string }) {
  return (
    <>
      <JsonLd data={breadcrumbList(items)} />
      <nav aria-label="Fil d'Ariane" className={cn("min-w-0", className)}>
        <ol className="flex min-w-0 items-center gap-1 text-[0.8125rem] text-muted-foreground">
          {items.map((item, index) => {
            const last = index === items.length - 1;
            return (
              <li key={item.path} className={cn("flex items-center gap-1", last ? "min-w-0" : "shrink-0")}>
                {index > 0 && <ChevronRight className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />}
                {last ? (
                  <span aria-current="page" className="truncate font-medium text-foreground">
                    {item.name}
                  </span>
                ) : (
                  <Link
                    href={item.path}
                    className="rounded-md px-0.5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  >
                    {item.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
