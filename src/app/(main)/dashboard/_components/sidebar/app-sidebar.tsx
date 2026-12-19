"use client";

import { useEffect, useState } from "react";

import Image from "next/image";
import Link from "next/link";

import { useShallow } from "zustand/react/shallow";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useAdminAccess } from "@/lib/admin-access";
import { canOpenPath } from "@/lib/admin-permissions";
import { LOGO_EVENT } from "@/lib/supabase/logo";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  candidateSidebarItems,
  centerSidebarItems,
  companySidebarItems,
  sidebarItems,
  trainingAdminSidebarGroup,
} from "@/navigation/sidebar/sidebar-items";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const [role, setRole] = useState<"company" | "candidate" | "center" | "admin" | "super_admin" | null>(null);
  const [navUser, setNavUser] = useState({ name: "", email: "", avatar: "" });
  const [isCompanyActive, setIsCompanyActive] = useState(false);
  const [isCenterVerified, setIsCenterVerified] = useState(false);
  const adminAccess = useAdminAccess();
  // Admin à droits limités : seules les rubriques qu'il peut voir
  const adminItems = [...sidebarItems, trainingAdminSidebarGroup]
    .map((group) => ({ ...group, items: group.items.filter((item) => canOpenPath(adminAccess, item.url)) }))
    .filter((group) => group.items.length > 0);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const userId = data.user.id;

      const { data: company } = await supabase
        .from("companies")
        .select("id, name, email, logo_url, company_status")
        .eq("id", userId)
        .maybeSingle();

      if (company) {
        setIsCompanyActive(company.company_status === "active");
        setRole("company");
        setNavUser({
          name: company.name ?? "",
          email: company.email ?? data.user.email ?? "",
          avatar: company.logo_url ?? "",
        });
        return;
      }

      const { data: center } = await supabase
        .from("training_centers")
        .select("name, email, logo_url, status")
        .eq("id", userId)
        .maybeSingle();

      if (center) {
        setIsCenterVerified(center.status === "verified");
        setRole("center");
        setNavUser({
          name: center.name ?? "",
          email: center.email ?? data.user.email ?? "",
          avatar: center.logo_url ?? "",
        });
        return;
      }

      const { data: admin } = await supabase.from("admins").select("role").eq("id", userId).maybeSingle();

      if (!admin) {
        // Candidat
        setRole("candidate");
        const { data: profile } = await supabase
          .from("profiles")
          .select("firstname, lastname, avatar_url")
          .eq("id", userId)
          .maybeSingle();
        setNavUser({
          name: `${profile?.firstname ?? ""} ${profile?.lastname ?? ""}`.trim() || (data.user.email ?? ""),
          email: data.user.email ?? "",
          avatar: profile?.avatar_url ?? "",
        });
        return;
      }

      setRole(admin.role === "super_admin" ? "super_admin" : "admin");
      setNavUser({
        name: data.user.user_metadata?.full_name ?? data.user.email ?? "",
        email: data.user.email ?? "",
        avatar: data.user.user_metadata?.avatar_url ?? "",
      });
    });
  }, []);

  // Logo changé depuis « Mon centre » ou « Mon entreprise » : mise à jour immédiate
  useEffect(() => {
    const onLogo = (e: Event) => {
      const url = (e as CustomEvent<string>).detail;
      setNavUser((u) => ({ ...u, avatar: url }));
    };
    window.addEventListener(LOGO_EVENT, onLogo);
    return () => window.removeEventListener(LOGO_EVENT, onLogo);
  }, []);

  const { sidebarVariant, sidebarCollapsible, isSynced } = usePreferencesStore(
    useShallow((s) => ({
      sidebarVariant: s.sidebarVariant,
      sidebarCollapsible: s.sidebarCollapsible,
      isSynced: s.isSynced,
    })),
  );

  const variant = isSynced ? sidebarVariant : props.variant;
  const collapsible = isSynced ? sidebarCollapsible : props.collapsible;

  return (
    <Sidebar {...props} variant={variant} collapsible={collapsible}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {role === "center" || role === "company" ? (
              // Espace centre ou entreprise : on dit où l'on est (son nom et son logo), pas « WeSafe Admin »
              <SidebarMenuButton
                asChild
                size="lg"
                className="rounded-xl hover:bg-foreground/[0.05] active:bg-foreground/[0.08]"
                tooltip={navUser.name || (role === "center" ? "Mon centre" : "Mon entreprise")}
              >
                <Link prefetch={false} href={role === "center" ? "/dashboard/centre" : "/dashboard/company"}>
                  {navUser.avatar ? (
                    <span className="flex size-8 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-white">
                      {/* biome-ignore lint/performance/noImgElement: logo hébergé sur Supabase Storage, domaine non déclaré pour next/image */}
                      <img src={navUser.avatar} alt="" className="size-full object-cover" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-primary to-brand-secondary">
                      <Image src="/W-fff.svg" alt="" width={14} height={16} className="h-4 w-auto" aria-hidden="true" />
                    </span>
                  )}
                  <span className="grid min-w-0 leading-tight">
                    <span className="truncate font-semibold text-sm">
                      {navUser.name || (role === "center" ? "Mon centre" : "Mon entreprise")}
                    </span>
                    <span className="truncate text-muted-foreground text-xs">
                      {role === "center" ? "Espace centre de formation" : "Espace entreprise"}
                    </span>
                  </span>
                </Link>
              </SidebarMenuButton>
            ) : (
              <SidebarMenuButton
                asChild
                size="lg"
                className="rounded-xl hover:bg-foreground/[0.05] active:bg-foreground/[0.08]"
                tooltip="WeSafe"
              >
                <Link prefetch={false} href="/dashboard/default">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-primary to-brand-secondary">
                    <Image src="/W-fff.svg" alt="" width={14} height={16} className="h-4 w-auto" aria-hidden="true" />
                  </span>
                  <span className="grid min-w-0 leading-tight">
                    <span className="truncate font-semibold text-sm">WeSafe</span>
                    <span className="truncate text-muted-foreground text-xs">
                      {role === "candidate" ? "Espace candidat" : "Back-office"}
                    </span>
                  </span>
                </Link>
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {role !== null && (
          <NavMain
            items={
              role === "company"
                ? companySidebarItems
                : role === "candidate"
                  ? candidateSidebarItems
                  : role === "center"
                    ? centerSidebarItems
                    : role === "super_admin"
                      ? [...sidebarItems, trainingAdminSidebarGroup]
                      : role === "admin"
                        ? adminItems
                        : []
            }
            isCompanyActive={role === "company" ? isCompanyActive : true}
            isCenterVerified={isCenterVerified}
            role={role}
          />
        )}
        {/* <NavDocuments items={data.documents} /> */}
        {/* <NavSecondary items={data.navSecondary} className="mt-auto" /> */}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={navUser} />
        <p className="px-2 text-[0.6875rem] text-muted-foreground/70 tabular-nums group-data-[collapsible=icon]:hidden">
          Version {process.env.NEXT_PUBLIC_APP_VERSION}
        </p>
      </SidebarFooter>
    </Sidebar>
  );
}
