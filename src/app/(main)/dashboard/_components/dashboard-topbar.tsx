"use client";

import { useEffect, useMemo, useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { PanelLeft } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { spring } from "@/components/landing/motion/springs";
import { useSidebar } from "@/components/ui/sidebar";
import { WesafeLogo } from "@/components/wesafe-logo";
import { cn } from "@/lib/utils";
import {
  candidateSidebarItems,
  centerSidebarItems,
  companySidebarItems,
  type NavGroup,
  sidebarItems,
  trainingAdminSidebarGroup,
} from "@/navigation/sidebar/sidebar-items";

import { NotificationsDrawer } from "./sidebar/notifications-drawer";
import { ThemeSwitcher } from "./sidebar/theme-switcher";

/** Bouton rond de la barre : même gabarit pour le menu, les notifications et le thème. */
export const topbarButton =
  "relative inline-flex size-9 items-center justify-center rounded-full text-foreground/80 outline-none transition-[background-color,color,transform] duration-100 [-webkit-tap-highlight-color:transparent] hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.92] active:bg-foreground/10 motion-reduce:active:scale-100";

const NAV_ITEMS = [
  ...companySidebarItems,
  ...centerSidebarItems,
  ...candidateSidebarItems,
  ...sidebarItems,
  trainingAdminSidebarGroup,
].flatMap((group: NavGroup) => group.items.filter((item) => item.url.startsWith("/dashboard")));

/** Titre de la page d'après le menu (préfixe d'URL le plus long). */
function navTitle(pathname: string): string | null {
  let best: { title: string; length: number } | null = null;
  for (const item of NAV_ITEMS) {
    const match = pathname === item.url || pathname.startsWith(`${item.url}/`);
    if (match && (!best || item.url.length > best.length)) best = { title: item.title, length: item.url.length };
  }
  return best?.title ?? null;
}

/** Hauteur de la barre : le grand titre « passe dessous » au-delà. */
const BAR_HEIGHT = 56;

/**
 * Suit le défilement : `scrolled` dès que le contenu passe sous la barre (filet + matériau),
 * `titleHidden` quand le grand titre (h1) de la page a disparu sous la barre.
 */
function useScrollState(pathname: string) {
  const [scrolled, setScrolled] = useState(false);
  const [titleHidden, setTitleHidden] = useState(false);
  const [pageTitle, setPageTitle] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // `pathname` relance l'observation à chaque page
    void pathname;
    setTitleHidden(false);
    setPageTitle(null);
    let observer: IntersectionObserver | null = null;
    let observed: Element | null = null;

    const attach = () => {
      const heading = document.querySelector("[data-slot=sidebar-inset] h1");
      if (!heading) return;
      // Le texte peut changer après coup (« Bonjour » puis « Bonjour, Karim » une fois le profil chargé)
      setPageTitle(heading.textContent?.trim() || null);
      if (heading === observed) return;
      observer?.disconnect();
      observed = heading;
      observer = new IntersectionObserver(
        ([entry]) => setTitleHidden(!entry.isIntersecting && entry.boundingClientRect.top < BAR_HEIGHT),
        { rootMargin: `-${BAR_HEIGHT}px 0px 0px 0px` },
      );
      observer.observe(heading);
    };

    // Les pages chargent leurs données côté client : le h1 peut arriver plus tard
    attach();
    const inset = document.querySelector("[data-slot=sidebar-inset]");
    const mutations = new MutationObserver(attach);
    if (inset) mutations.observe(inset, { childList: true, subtree: true, characterData: true });
    return () => {
      mutations.disconnect();
      observer?.disconnect();
    };
  }, [pathname]);

  return { scrolled, titleHidden, pageTitle };
}

export function DashboardTopbar() {
  const pathname = usePathname();
  const { toggleSidebar, isMobile, open, openMobile } = useSidebar();
  const { scrolled, titleHidden, pageTitle } = useScrollState(pathname);
  const fallbackTitle = useMemo(() => navTitle(pathname), [pathname]);

  const title = pageTitle ?? fallbackTitle;
  // Sans h1 sur la page, le titre du menu prend le relais dès qu'on défile
  const showTitle = Boolean(title) && (pageTitle ? titleHidden : scrolled);
  const sidebarOpen = isMobile ? openMobile : open;

  return (
    <MotionConfig reducedMotion="user">
      <header
        data-scrolled={scrolled || undefined}
        className={cn(
          "group/topbar relative z-50 flex h-14 shrink-0 items-center",
          // Barre collante (préférence par défaut) : matériau translucide par-dessus le contenu
          "[html[data-navbar-style=sticky]_&]:sticky [html[data-navbar-style=sticky]_&]:top-0 [html[data-navbar-style=sticky]_&]:rounded-t-[inherit]",
          "bg-background/70 backdrop-blur-xl backdrop-saturate-[1.8] supports-[not(backdrop-filter:blur(0))]:bg-background",
          "motion-safe:transition-[box-shadow,background-color] motion-safe:duration-200",
          // Filet uniquement quand du contenu passe dessous (effet de bord de défilement)
          "shadow-[0_1px_0_0_transparent] data-scrolled:shadow-[0_1px_0_0_var(--border)]",
          "[@media(prefers-reduced-transparency:reduce)]:bg-background [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none",
          "[@media(prefers-contrast:more)]:shadow-[0_1px_0_0_var(--border)]",
        )}
      >
        <div className="relative flex w-full items-center justify-between gap-3 px-3 lg:px-5">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? "Masquer le menu" : "Afficher le menu"}
            aria-expanded={sidebarOpen}
            className={topbarButton}
          >
            <PanelLeft className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {/* Centre : logo au repos, titre de la page une fois le grand titre défilé */}
          <div className="-translate-x-1/2 pointer-events-none absolute left-1/2 flex h-full max-w-[calc(100%-10rem)] items-center justify-center">
            <AnimatePresence initial={false} mode="popLayout">
              {showTitle ? (
                <motion.span
                  key="title"
                  initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: 6, filter: "blur(4px)" }}
                  transition={spring.snappy}
                  className="truncate font-semibold text-[0.9375rem] tracking-[-0.01em]"
                  aria-hidden="true"
                >
                  {title}
                </motion.span>
              ) : (
                <motion.div
                  key="logo"
                  initial={{ opacity: 0, y: -6, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
                  transition={spring.snappy}
                  className="pointer-events-auto"
                >
                  <Link
                    href="/"
                    aria-label="WeSafe, accueil du site"
                    className="flex items-center rounded-md outline-none transition-opacity duration-100 hover:opacity-80 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:opacity-60"
                  >
                    <WesafeLogo width={98} height={33} className="h-6 w-auto" priority />
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-1">
            <NotificationsDrawer />
            <ThemeSwitcher />
          </div>
        </div>
      </header>
    </MotionConfig>
  );
}
