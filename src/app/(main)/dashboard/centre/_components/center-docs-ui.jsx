"use client";

import Link from "next/link";

import { AlertCircle, Check, Clock, X } from "lucide-react";

import { CENTER_DOCUMENTS, getCurrentCenterDocument } from "@/lib/training/center";
import { DOCUMENT_STATUS } from "@/lib/training/training";
import { cn } from "@/lib/utils";

/*
 * État des documents légaux d'un centre, partagé par « Mon centre » (résumé)
 * et « Documents légaux » (suivi du dossier) : même pastilles que les pages
 * entreprise.
 */

export const CENTER_DOC_STATUS = {
  ...DOCUMENT_STATUS,
  missing: { label: "À envoyer", className: "bg-primary/10 text-primary" },
};

/** Statut affiché d'un type de document (missing si rien n'a été envoyé). */
export const centerDocStatus = (documents, code) => getCurrentCenterDocument(documents, code)?.status ?? "missing";

/** Petite marque d'état : coche, horloge, croix, alerte ou rond vide. */
export function DocMark({ status }) {
  const Icon = { verified: Check, pending: Clock, rejected: X, expired: AlertCircle }[status];
  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full",
        status === "verified" && "bg-emerald-500 text-white",
        status === "pending" && "bg-amber-500 text-white",
        (status === "rejected" || status === "expired") && "bg-red-500 text-white",
        status === "missing" && "border-2 border-muted-foreground/30 border-dashed",
      )}
      aria-hidden="true"
    >
      {Icon && <Icon className="size-3" strokeWidth={3} />}
    </span>
  );
}

/** Liste des 4 documents avec leur état ; chaque ligne mène au document. */
export function DocChecklist({ documents, hrefFor }) {
  return (
    <ul className="-mx-2 flex flex-col">
      {CENTER_DOCUMENTS.map((def) => {
        const status = centerDocStatus(documents, def.code);
        return (
          <li key={def.code}>
            <Link
              href={hrefFor(def.code)}
              className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring active:bg-muted"
            >
              <DocMark status={status} />
              <span className={cn("flex-1", status === "verified" && "text-muted-foreground")}>{def.shortLabel}</span>
              <span
                className={cn(
                  "text-xs",
                  status === "rejected" || status === "expired"
                    ? "font-medium text-red-600 dark:text-red-400"
                    : "text-muted-foreground",
                )}
              >
                {CENTER_DOC_STATUS[status].label}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
