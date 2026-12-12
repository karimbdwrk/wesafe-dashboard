"use client";

import { useId, useState } from "react";

import Link from "next/link";

import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Colonne du pied de page. Sur mobile, section repliable (titre = bouton, comme
 * le pied de page d'apple.com) ; à partir de md, toujours dépliée avec un titre simple.
 * Repliée, la liste est `invisible` : hors de l'arbre d'accessibilité et du Tab.
 */
export function FooterSection({ title, links }) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <div className="border-border/60 border-b last:border-b-0 md:border-0">
      <h3 className="hidden font-semibold text-[0.75rem] text-foreground tracking-[0.01em] md:block">{title}</h3>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full touch-manipulation items-center justify-between font-semibold text-[0.875rem] text-foreground tracking-[-0.005em] transition-opacity [-webkit-tap-highlight-color:transparent] active:opacity-60 md:hidden"
      >
        {title}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>

      <div
        id={listId}
        className={cn(
          "grid transition-[grid-template-rows,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none md:visible md:grid-rows-[1fr]",
          open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
        )}
      >
        <ul className="flex min-h-0 flex-col gap-0.5 overflow-hidden pb-3 md:mt-3 md:gap-2.5 md:pb-0">
          {links.map((link) => (
            <li key={link.href}>
              <FooterLink {...link} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function FooterLink({ href, label }) {
  const className =
    "inline-flex min-h-10 items-center text-[0.875rem] text-muted-foreground transition-colors [-webkit-tap-highlight-color:transparent] hover:text-foreground active:opacity-60 md:min-h-0 md:text-[0.8125rem]";
  if (/^(mailto:|https?:)/.test(href)) {
    return (
      <a href={href} className={className}>
        {label}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}
