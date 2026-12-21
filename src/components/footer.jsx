import Link from "next/link";

import { AppStoreBadges } from "@/components/app-store-badges";
import { FooterSection } from "@/components/footer-section";
import { WesafeLogo } from "@/components/wesafe-logo";

/* Plan du site : regroupé par public plutôt que par type de page. */
const SECTIONS = [
  {
    title: "Candidats",
    links: [
      { label: "Offres d'emploi", href: "/jobs" },
      { label: "Formations", href: "/formations" },
      { label: "Entreprises qui recrutent", href: "/entreprises" },
      { label: "Centres de formation", href: "/centres" },
      { label: "Créer un compte", href: "/auth/register?role=candidate" },
    ],
  },
  {
    title: "Professionnels",
    links: [
      { label: "Tarifs", href: "/tarifs" },
      { label: "Inscrire mon entreprise", href: "/auth/register?role=pro" },
      { label: "Inscrire mon centre de formation", href: "/auth/register?role=center" },
      { label: "Se connecter", href: "/auth/login" },
    ],
  },
  {
    title: "WeSafe",
    links: [
      { label: "À propos", href: "/a-propos" },
      { label: "Blog", href: "/blog" },
      { label: "Contact", href: "/contact" },
      { label: "Support", href: "mailto:support@wesafeapp.fr" },
    ],
  },
  {
    title: "Légal",
    links: [
      { label: "Mentions légales", href: "/mentions-legales" },
      { label: "Confidentialité", href: "/politique-de-confidentialite" },
      { label: "CGU", href: "/conditions-generales-d-utilisation" },
      { label: "CGV", href: "/conditions-generales-de-vente" },
      { label: "Supprimer mon compte", href: "/supprimer-mon-compte" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-border/60 border-t bg-secondary/30">
      <div className="mx-auto max-w-7xl px-6 pt-14 pb-8 md:pt-16">
        <div className="grid gap-10 md:grid-cols-4 md:gap-8 lg:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))]">
          <div className="max-w-xs md:col-span-4 md:max-w-none lg:col-span-1 lg:max-w-xs">
            <Link href="/" aria-label="WeSafe, accueil" className="inline-flex">
              <WesafeLogo width={116} height={39} className="h-8 w-auto" />
            </Link>
            <p className="mt-4 max-w-xs text-[0.875rem] text-muted-foreground leading-relaxed">
              La plateforme de recrutement dédiée aux professionnels de la sécurité privée.
            </p>
            <p className="mt-6 mb-3 font-semibold text-[0.75rem] text-foreground tracking-[0.01em]">
              Téléchargez l'application
            </p>
            <AppStoreBadges height={36} />
          </div>

          <nav aria-label="Plan du site" className="border-border/60 border-t md:contents md:border-0">
            {SECTIONS.map((section) => (
              <FooterSection key={section.title} {...section} />
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-border/60 border-t pt-6 text-[0.75rem] text-muted-foreground md:mt-14 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} WeSafe Recruitment. Tous droits réservés.</p>
          <p>
            Recrutement dans la sécurité privée, en France.
            <span className="ml-2 tabular-nums opacity-70">v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
