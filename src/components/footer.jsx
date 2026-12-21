import Link from "next/link";

import { AppStoreBadges } from "@/components/app-store-badges";
import { FooterLink, FooterSection } from "@/components/footer-section";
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
];

/* Consulté rarement : une ligne discrète en bas, toujours visible, plutôt qu'une colonne. */
const LEGAL_LINKS = [
  { label: "Mentions légales", href: "/mentions-legales" },
  { label: "Confidentialité", href: "/politique-de-confidentialite" },
  { label: "CGU", href: "/conditions-generales-d-utilisation" },
  { label: "CGV", href: "/conditions-generales-de-vente" },
  { label: "Supprimer mon compte", href: "/supprimer-mon-compte" },
];

export function Footer() {
  return (
    <footer className="bg-foreground/[0.035] dark:bg-foreground/[0.05]">
      <div className="mx-auto max-w-7xl px-6 pt-14 pb-8 md:pt-16">
        <div className="grid gap-10 md:grid-cols-3 md:gap-x-8 md:gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          {/* Tablette : marque à gauche, téléchargement à droite ; ordinateur : une seule colonne */}
          <div className="flex flex-col gap-7 md:col-span-3 md:flex-row md:items-end md:justify-between lg:col-span-1 lg:flex-col lg:items-start lg:justify-start">
            <div>
              <Link
                href="/"
                aria-label="WeSafe, accueil"
                className="inline-flex touch-manipulation transition-opacity duration-150 active:opacity-60 active:duration-0"
              >
                <WesafeLogo width={116} height={39} className="h-8 w-auto" />
              </Link>
              <p className="mt-4 max-w-[19rem] text-balance font-medium text-[1.0625rem] text-foreground leading-snug tracking-[-0.012em]">
                La plateforme de recrutement dédiée aux professionnels de la sécurité privée.
              </p>
            </div>
            <div>
              <p className="mb-3 text-[0.8125rem] text-foreground/70">Téléchargez l'application</p>
              <AppStoreBadges height={40} />
            </div>
          </div>

          <nav aria-label="Plan du site" className="border-foreground/10 border-y md:contents md:border-0">
            {SECTIONS.map((section) => (
              <FooterSection key={section.title} {...section} />
            ))}
          </nav>
        </div>

        <div className="mt-8 flex flex-col gap-4 text-[0.75rem] md:mt-14 md:border-foreground/10 md:border-t md:pt-5 xl:flex-row-reverse xl:items-center xl:justify-between">
          <nav aria-label="Informations légales">
            <ul className="flex flex-wrap gap-x-5 md:gap-x-6">
              {LEGAL_LINKS.map((link) => (
                <li key={link.href}>
                  <FooterLink {...link} className="text-[0.75rem] md:text-[0.75rem]" />
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-wrap items-center gap-x-4 text-foreground/65">
            <p>
              © {new Date().getFullYear()} WeSafe Recruitment. Tous droits réservés.
              <span className="ml-2 tabular-nums">v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
            </p>
            <p>
              Conception{" "}
              <a
                href="https://badwork.fr"
                target="_blank"
                rel="noopener"
                className="inline-flex min-h-10 touch-manipulation items-center whitespace-nowrap rounded-sm font-medium text-foreground/80 outline-none transition-[color,opacity] duration-150 [-webkit-tap-highlight-color:transparent] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:opacity-60 active:duration-0 md:min-h-8"
              >
                badwork | digital
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
