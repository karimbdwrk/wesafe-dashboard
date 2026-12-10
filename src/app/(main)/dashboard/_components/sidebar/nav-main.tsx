"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { ChevronRight, Lock, PlusCircleIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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

interface NavMainProps {
  readonly items: readonly NavGroup[];
  readonly isCompanyActive?: boolean;
  /** Centre validé : sinon les pages hors validation (formations, formateurs…) sont verrouillées. */
  readonly isCenterVerified?: boolean;
  readonly role?: "company" | "candidate" | "center" | "admin" | "super_admin" | null;
}

const IsComingSoon = () => (
  <span className="ml-auto rounded-md bg-gray-200 px-2 py-1 text-xs dark:text-gray-800">Soon</span>
);

/** Entrée de menu d'un centre non validé : visible mais inactive, un clic explique pourquoi. */
const LockedNavItem = ({ item }: { item: NavMainItem }) => (
  <SidebarMenuItem>
    <SidebarMenuButton
      aria-disabled
      tooltip={`${item.title} · après validation`}
      className="cursor-not-allowed opacity-50 hover:bg-transparent active:bg-transparent"
      onClick={() =>
        toast("Disponible après la validation de votre centre", { description: centerLockMessage("pending") })
      }
    >
      {item.icon && <item.icon />}
      <span>{item.title}</span>
      <Lock className="ml-auto size-3.5" aria-label="Verrouillé" />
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
            >
              <Link prefetch={false} href={item.url} target={item.newTab ? "_blank" : undefined}>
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

  const isItemActive = (url: string, subItems?: NavMainItem["subItems"]) => {
    if (subItems?.length) {
      return subItems.some((sub) => path.startsWith(sub.url));
    }
    return path === url;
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
                  className={`min-w-8 rounded-full bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground justify-center${!isCompanyActive ? " opacity-60" : ""}`}
                >
                  <PlusCircleIcon />
                  <span>Nouvelle offre</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
      {items.map((group) => (
        <SidebarGroup key={group.id}>
          {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
          <SidebarGroupContent className="flex flex-col gap-2">
            <SidebarMenu>
              {group.items.map((item) => {
                if (role === "center" && isCenterPathLocked(item.url, isCenterVerified)) {
                  return <LockedNavItem key={item.title} item={item} />;
                }
                if (state === "collapsed" && !isMobile) {
                  // If no subItems, just render the button as a link
                  if (!item.subItems) {
                    const msgBadge =
                      item.url === "/dashboard/messages" && unreadMessages > 0 ? (
                        <Badge className="ml-auto h-4 min-w-4 rounded-full px-1 text-[10px]">
                          {unreadMessages > 99 ? "99+" : unreadMessages}
                        </Badge>
                      ) : null;
                    return (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton
                          asChild
                          aria-disabled={item.comingSoon}
                          tooltip={item.title}
                          isActive={isItemActive(item.url)}
                        >
                          <Link prefetch={false} href={item.url} target={item.newTab ? "_blank" : undefined}>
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
                const expandedBadge =
                  item.url === "/dashboard/messages" && unreadMessages > 0 ? (
                    <Badge className="ml-auto h-4 min-w-4 rounded-full px-1 text-[10px]">
                      {unreadMessages > 99 ? "99+" : unreadMessages}
                    </Badge>
                  ) : undefined;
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
