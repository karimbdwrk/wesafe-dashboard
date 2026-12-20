import Link from "next/link";

import { Briefcase, GraduationCap, House, Search } from "lucide-react";
import type { Metadata } from "next";

import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

/**
 * Page 404 du site public (toute URL inconnue hors /dashboard, qui a la
 * sienne). Statut 404 et noindex posés par Next.js.
 */
export const metadata: Metadata = {
  title: { absolute: "Page introuvable | WeSafe" },
  description: "Cette page n'existe pas ou n'est plus disponible sur WeSafe.",
  robots: { index: false, follow: true },
};

const LINKS = [
  { href: "/jobs", label: "Offres d'emploi", hint: "CDI, CDD et missions Last Minute", icon: Briefcase },
  { href: "/formations", label: "Formations", hint: "SSIAP, APS, SST… près de chez vous", icon: GraduationCap },
  { href: "/", label: "Accueil", hint: "Découvrir WeSafe", icon: House },
];

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mt-16 bg-background">
        <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-6 py-20 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <Search className="size-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-5 font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">Erreur 404</p>
          <h1 className="mt-2 text-balance font-(family-name:--font-heading) font-bold text-[2rem] text-foreground leading-[1.1] tracking-[-0.025em]">
            Page introuvable
          </h1>
          <p className="mt-3 text-[0.9375rem] text-muted-foreground leading-relaxed">
            Cette page n&apos;existe pas ou n&apos;est plus disponible. Le lien est peut-être incomplet, ou la page a
            été déplacée.
          </p>

          <ul className="mt-8 w-full divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/70 bg-card text-left">
            {LINKS.map(({ href, label, hint, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex items-center gap-3.5 px-4 py-3.5 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 active:opacity-70"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-[1.125rem]" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">
                      {label}
                    </span>
                    <span className="block text-[0.8125rem] text-muted-foreground">{hint}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <Footer />
    </>
  );
}
