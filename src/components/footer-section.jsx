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
    <div className="border-foreground/10 border-b last:border-b-0 md:border-0">
      <h3 className="hidden font-semibold text-[0.8125rem] text-foreground md:block">{title}</h3>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full touch-manipulation items-center justify-between font-semibold text-[0.9375rem] text-foreground tracking-[-0.008em] transition-opacity duration-150 [-webkit-tap-highlight-color:transparent] active:opacity-60 active:duration-0 md:hidden"
      >
        {title}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 text-foreground/60 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>

      <div
        id={listId}
        className={cn(
          "grid transition-[grid-template-rows,visibility,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-opacity md:visible md:grid-rows-[1fr] md:opacity-100",
          open ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0",
        )}
      >
        <ul className="flex min-h-0 flex-col gap-0.5 overflow-hidden pb-3 md:mt-2 md:gap-0 md:pb-0">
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

/** Lien du pied de page : réagit dès l'appui ; zone cliquable de 40 px au doigt, 32 px à la souris, sans trou entre les lignes. */
export function FooterLink({ href, label, className: extra }) {
  const className = cn(
    "inline-flex min-h-10 touch-manipulation items-center rounded-sm text-[0.9375rem] text-foreground/70 outline-none transition-[color,opacity] duration-150 [-webkit-tap-highlight-color:transparent] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:opacity-60 active:duration-0 md:min-h-8 md:text-[0.8125rem]",
    extra,
  );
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
