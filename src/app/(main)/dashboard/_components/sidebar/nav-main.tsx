"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { ChevronRight, Lock, Plus } from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";

import { spring } from "@/components/landing/motion/springs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { centerLockMessage, isCenterPathLocked } from "@/lib/training/center";
import type { NavGroup, NavMainItem } from "@/navigation/sidebar/sidebar-items";

import { useNotifications } from "../notification-context";
import { useCandidateNavCounts } from "./candidate-nav-counts";

interface NavMainProps {
  readonly items: readonly NavGroup[];
  readonly isCompanyActive?: boolean;
  /** Centre validé : sinon les pages hors validation (formations, formateurs…) sont verrouillées. */
  readonly isCenterVerified?: boolean;
  readonly role?: "company" | "candidate" | "center" | "admin" | "super_admin" | null;
}

const IsComingSoon = () => (
  <span className="ml-auto rounded-full bg-muted px-2 py-0.5 font-medium text-[0.6875rem] text-muted-foreground">
    Bientôt
  </span>
);

/**
 * Style des entrées : la teinte de survol de la barre (--sidebar-accent) est identique à son fond
 * en mode clair, d'où un survol en surimpression légère et une sélection teintée de la couleur de marque.
 */
const NAV_BUTTON =
  "relative isolate h-9 rounded-lg px-2.5 font-medium text-[0.875rem] text-sidebar-foreground/80 transition-colors hover:bg-foreground/[0.05] hover:text-sidebar-foreground active:bg-foreground/[0.08] data-[active=true]:bg-transparent data-[active=true]:font-semibold data-[active=true]:text-primary data-[state=open]:hover:bg-foreground/[0.05] [&>svg]:size-[18px] [&>svg]:text-sidebar-foreground/55 data-[active=true]:[&>svg]:text-primary [-webkit-tap-highlight-color:transparent]";

/** Fond de l'entrée active : glisse d'une entrée à l'autre (spring, interruptible). */
const ActivePill = () => (
  <motion.span
    layoutId="sidebar-active"
    transition={spring.ui}
    className="-z-10 absolute inset-0 rounded-lg bg-primary/10 dark:bg-primary/15"
    aria-hidden="true"
  />
);

const CountBadge = ({ count }: { count: number }) => (
  <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-semibold text-[0.6875rem] text-primary-foreground tabular-nums">
    {count > 99 ? "99+" : count}
  </span>
);

/** Entrée de menu d'un centre non validé : visible mais inactive, un clic explique pourquoi. */
const LockedNavItem = ({ item }: { item: NavMainItem }) => (
  <SidebarMenuItem>
    <SidebarMenuButton
      aria-disabled
      tooltip={`${item.title} · après validation`}
      className={`${NAV_BUTTON} cursor-not-allowed opacity-50 hover:bg-transparent active:bg-transparent`}
      onClick={() =>
        toast("Disponible après la validation de votre centre", { description: centerLockMessage("pending") })
      }
    >
      {item.icon && <item.icon />}
      <span>{item.title}</span>
      <Lock className="ml-auto size-3.5!" aria-label="Verrouillé" />
    </SidebarMenuButton>
  </SidebarMenuItem>
);

const NavItemExpanded = ({
  item,
  isActive,
  isSubmenuOpen,
  badge,
}: {
  item: NavMainItem;
  isActive: (url: string, subItems?: NavMainItem["subItems"]) => boolean;
  isSubmenuOpen: (subItems?: NavMainItem["subItems"]) => boolean;
  badge?: React.ReactNode;
}) => {
  return (
    <Collapsible key={item.title} asChild defaultOpen={isSubmenuOpen(item.subItems)} className="group/collapsible">
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          {item.subItems ? (
            <SidebarMenuButton
              disabled={item.comingSoon}
              isActive={isActive(item.url, item.subItems)}
              tooltip={item.title}
              className={NAV_BUTTON}
            >
              {item.icon && <item.icon />}
              <span>{item.title}</span>
              {item.comingSoon && <IsComingSoon />}
              <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          ) : (
            <SidebarMenuButton
              asChild
              aria-disabled={item.comingSoon}
              isActive={isActive(item.url)}
              tooltip={item.title}
              className={NAV_BUTTON}
            >
              <Link
                prefetch={false}
                href={item.url}
                target={item.newTab ? "_blank" : undefined}
                aria-current={isActive(item.url) ? "page" : undefined}
              >
                {isActive(item.url) && <ActivePill />}
                {item.icon && <item.icon />}
                <span>{item.title}</span>
                {item.comingSoon && <IsComingSoon />}
                {badge}
              </Link>
            </SidebarMenuButton>
          )}
        </CollapsibleTrigger>
        {item.subItems && (
          <CollapsibleContent>
            <SidebarMenuSub>
              {item.subItems.map((subItem) => (
                <SidebarMenuSubItem key={subItem.title}>
                  <SidebarMenuSubButton aria-disabled={subItem.comingSoon} isActive={isActive(subItem.url)} asChild>
                    <Link prefetch={false} href={subItem.url} target={subItem.newTab ? "_blank" : undefined}>
                      {subItem.icon && <subItem.icon />}
                      <span>{subItem.title}</span>
                      {subItem.comingSoon && <IsComingSoon />}
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </CollapsibleContent>
        )}
      </SidebarMenuItem>
    </Collapsible>
  );
};

const NavItemCollapsed = ({
  item,
  isActive,
}: {
  item: NavMainItem;
  isActive: (url: string, subItems?: NavMainItem["subItems"]) => boolean;
}) => {
  return (
    <SidebarMenuItem key={item.title}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton
            disabled={item.comingSoon}
            tooltip={item.title}
            isActive={isActive(item.url, item.subItems)}
            className={NAV_BUTTON}
          >
            {item.icon && <item.icon />}
            <span>{item.title}</span>
            <ChevronRight />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-50 space-y-1" side="right" align="start">
          {item.subItems?.map((subItem) => (
            <DropdownMenuItem key={subItem.title} asChild>
              <SidebarMenuSubButton
                key={subItem.title}
                asChild
                className="focus-visible:ring-0"
                aria-disabled={subItem.comingSoon}
                isActive={isActive(subItem.url)}
              >
                <Link prefetch={false} href={subItem.url} target={subItem.newTab ? "_blank" : undefined}>
                  {subItem.icon && <subItem.icon className="[&>svg]:text-sidebar-foreground" />}
                  <span>{subItem.title}</span>
                  {subItem.comingSoon && <IsComingSoon />}
                </Link>
              </SidebarMenuSubButton>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  );
};

export function NavMain({ items, isCompanyActive = true, isCenterVerified = true, role }: NavMainProps) {
  const path = usePathname();
  const router = useRouter();
  const { state, isMobile } = useSidebar();
  const { unreadMessages } = useNotifications();
  const candidateCounts = useCandidateNavCounts(role === "candidate");
  // Pastille par URL de menu : messages de support (super admin), messages et contrats (candidat)
  const counts: Record<string, number> = { "/dashboard/messages": unreadMessages, ...candidateCounts };
  const badgeFor = (url: string) => (counts[url] > 0 ? <CountBadge count={counts[url]} /> : undefined);

  function handleNewOffer() {
    if (!isCompanyActive) {
      toast.error("Compte en attente de validation", {
        description:
          "Votre compte est en cours de vérification par notre équipe. Vous pourrez publier des offres dès son activation.",
      });
      return;
    }
    router.push("/dashboard/my-jobs?new=true");
  }

  // Lien actif : l'URL du menu la plus précise qui contient la page (une candidature ouverte
  // allume « Mes candidatures », sans allumer l'accueil /dashboard/candidat)
  const menuUrls = items.flatMap((g) => g.items.flatMap((i) => [i.url, ...(i.subItems ?? []).map((s) => s.url)]));
  const matches = (url: string) => path === url || path.startsWith(`${url}/`);
  const activeUrl = menuUrls.filter(matches).sort((a, b) => b.length - a.length)[0];
  const isItemActive = (url: string, subItems?: NavMainItem["subItems"]) => {
    if (subItems?.length) {
      return subItems.some((sub) => path.startsWith(sub.url));
    }
    return url === activeUrl;
  };

  const isSubmenuOpen = (subItems?: NavMainItem["subItems"]) => {
    return subItems?.some((sub) => path.startsWith(sub.url)) ?? false;
  };

  return (
    <>
      {role === "company" && (
        <SidebarGroup>
          <SidebarGroupContent className="flex flex-col gap-2">
            <SidebarMenu>
              <SidebarMenuItem className="flex items-center gap-2">
                <SidebarMenuButton
                  tooltip="Nouvelle offre"
                  onClick={handleNewOffer}
                  className={`h-9 min-w-8 justify-center rounded-full bg-primary font-semibold text-primary-foreground shadow-[0_6px_16px_-8px_var(--brand-glow,rgb(109_94_248/0.6))] transition-[background-color,transform] duration-100 hover:bg-primary/90 hover:text-primary-foreground active:scale-[0.98] active:bg-primary/90 active:text-primary-foreground motion-reduce:active:scale-100 [&>svg]:size-4${!isCompanyActive ? " opacity-60" : ""}`}
                >
                  <Plus strokeWidth={2.5} />
                  <span>Nouvelle offre</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
      {items.map((group) => (
        <SidebarGroup key={group.id}>
          {group.label && (
            <SidebarGroupLabel className="px-2.5 font-semibold text-[0.75rem] text-sidebar-foreground/50">
              {group.label}
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent className="flex flex-col gap-2">
            <SidebarMenu className="gap-0.5">
              {group.items.map((item) => {
                if (role === "center" && isCenterPathLocked(item.url, isCenterVerified)) {
                  return <LockedNavItem key={item.title} item={item} />;
                }
                if (state === "collapsed" && !isMobile) {
                  // If no subItems, just render the button as a link
                  if (!item.subItems) {
                    const msgBadge = badgeFor(item.url);
                    return (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton
                          asChild
                          aria-disabled={item.comingSoon}
                          tooltip={item.title}
                          isActive={isItemActive(item.url)}
                          className={NAV_BUTTON}
                        >
                          <Link
                            prefetch={false}
                            href={item.url}
                            target={item.newTab ? "_blank" : undefined}
                            aria-current={isItemActive(item.url) ? "page" : undefined}
                          >
                            {isItemActive(item.url) && <ActivePill />}
                            {item.icon && <item.icon />}
                            <span>{item.title}</span>
                            {msgBadge}
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }
                  // Otherwise, render the dropdown as before
                  return <NavItemCollapsed key={item.title} item={item} isActive={isItemActive} />;
                }
                // Expanded view
                const expandedBadge = badgeFor(item.url);
                return (
                  <NavItemExpanded
                    key={item.title}
                    item={item}
                    isActive={isItemActive}
                    isSubmenuOpen={isSubmenuOpen}
                    badge={expandedBadge}
                  />
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}
