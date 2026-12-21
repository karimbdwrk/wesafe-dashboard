import Link from "next/link";

import { BadgeCheck, Info, LockKeyhole, TriangleAlert } from "lucide-react";

import { LegalToc, LegalTocMobile } from "@/components/legal/legal-toc";
import { cn } from "@/lib/utils";

/* Les quatre documents, dans le même ordre partout : on passe de l'un à l'autre depuis l'en-tête. */
const DOCUMENTS = [
  { label: "Mentions légales", short: "Mentions", href: "/mentions-legales" },
  { label: "Confidentialité", href: "/politique-de-confidentialite" },
  { label: "CGU", href: "/conditions-generales-d-utilisation" },
  { label: "CGV", href: "/conditions-generales-de-vente" },
];

/**
 * Mise en page commune des pages légales : titre, passage d'un document à l'autre,
 * sommaire (colonne collante sur ordinateur, barre collante sur mobile) et texte.
 * `sections` : [{ id, label }], mêmes id que les <section> du contenu.
 */
export function LegalPage({ path, title, meta, sections, children }) {
  return (
    <div className="mt-[72px] min-h-screen bg-background">
      <header className="mx-auto max-w-6xl px-6 pt-12 md:pt-16">
        <h1 className="max-w-3xl text-balance font-(family-name:--font-heading) font-bold text-[2.25rem] text-foreground leading-[1.07] tracking-[-0.028em] md:text-[3.25rem]">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-[0.9375rem] text-foreground/70 leading-relaxed">{meta}</p>

        <nav aria-label="Documents légaux" className="-mx-6 mt-8 overflow-x-auto px-6 [scrollbar-width:none]">
          <ul className="flex w-max gap-1 rounded-full bg-foreground/[0.05] p-1 dark:bg-foreground/[0.08]">
            {DOCUMENTS.map((doc) => (
              <li key={doc.href}>
                <Link
                  href={doc.href}
                  aria-current={doc.href === path ? "page" : undefined}
                  className={cn(
                    "flex min-h-9 touch-manipulation items-center whitespace-nowrap rounded-full px-3 font-medium text-[0.8125rem] sm:px-3.5 outline-none transition-[color,opacity] duration-150 [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:opacity-60 active:duration-0 max-md:min-h-10",
                    doc.href === path
                      ? "bg-background text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-foreground/15"
                      : "text-foreground/70 hover:text-foreground",
                  )}
                >
                  {doc.short ? (
                    <>
                      <span className="sm:hidden">{doc.short}</span>
                      <span className="hidden sm:inline">{doc.label}</span>
                    </>
                  ) : (
                    doc.label
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <LegalTocMobile sections={sections} />

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-16 px-6 pt-8 pb-20 lg:grid-cols-[15rem_minmax(0,1fr)] lg:pt-14 lg:pb-28">
        <aside className="hidden lg:block">
          <LegalToc sections={sections} />
        </aside>
        <article className="min-w-0 max-w-[46rem] text-[1rem] [&>section+section]:mt-14 [&>section]:scroll-mt-36 lg:[&>section]:scroll-mt-24">
          {children}
        </article>
      </div>
    </div>
  );
}

export function SectionTitle({ children }) {
  return (
    <h2 className="mb-5 text-balance font-(family-name:--font-heading) font-semibold text-[1.5rem] text-foreground leading-tight tracking-[-0.02em] md:text-[1.75rem]">
      {children}
    </h2>
  );
}

export function SubTitle({ children }) {
  return (
    <h3 className="mt-9 mb-2.5 font-semibold text-[1.0625rem] text-foreground leading-snug tracking-[-0.012em]">
      {children}
    </h3>
  );
}

/* La couleur est portée par l'icône seulement : le texte garde un contraste plein en clair comme en sombre. */
const TONES = {
  info: { icon: Info, color: "text-blue-600 dark:text-blue-400" },
  warn: { icon: TriangleAlert, color: "text-amber-600 dark:text-amber-400" },
  privacy: { icon: LockKeyhole, color: "text-primary" },
  success: { icon: BadgeCheck, color: "text-green-600 dark:text-green-400" },
};

function Callout({ tone, children }) {
  const { icon: Icon, color } = TONES[tone];
  return (
    <div className="my-6 flex gap-3.5 rounded-2xl bg-foreground/[0.04] p-5 text-[0.9375rem] text-foreground/80 leading-relaxed dark:bg-foreground/[0.07] [&_strong]:text-foreground">
      <Icon className={cn("mt-[0.2rem] size-[1.125rem] shrink-0", color)} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export const CardInfo = ({ children }) => <Callout tone="info">{children}</Callout>;
export const CardWarn = ({ children }) => <Callout tone="warn">{children}</Callout>;
export const CardRgpd = ({ children }) => <Callout tone="privacy">{children}</Callout>;
export const CardGreen = ({ children }) => <Callout tone="success">{children}</Callout>;

const BADGE = "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 font-semibold text-xs";

export function BadgeCandidat() {
  return (
    <span className={cn(BADGE, "bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300")}>Candidat</span>
  );
}

export function BadgePro() {
  return (
    <span className={cn(BADGE, "bg-green-500/10 text-green-800 dark:bg-green-400/15 dark:text-green-300")}>
      Entreprise
    </span>
  );
}

export function BadgeCentre() {
  return (
    <span className={cn(BADGE, "bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300")}>
      Centre
    </span>
  );
}
