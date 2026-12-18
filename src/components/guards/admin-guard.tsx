"use client";

import { useEffect } from "react";

import { usePathname, useRouter } from "next/navigation";

import { useAdminAccess } from "@/lib/admin-access";
import { canAny, canOpenPath } from "@/lib/admin-permissions";

/**
 * Réserve une page aux administrateurs du dashboard qui ont le droit « Voir »
 * sur sa rubrique (`modules`, sinon déduite de l'adresse : voir
 * MODULES.paths dans src/lib/admin-permissions.js). Super admin : toujours.
 * Les RLS, triggers et routes API vérifient aussi en base : ce garde n'évite
 * que d'afficher une page inutilisable.
 */
export function AdminGuard({ children, modules }: { children: React.ReactNode; modules?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const access = useAdminAccess();

  const allowed =
    !!access && (modules ? access.role === "super_admin" || canAny(access, modules) : canOpenPath(access, pathname));

  useEffect(() => {
    if (access === undefined) return;
    if (access === null) router.replace("/");
    else if (!allowed) router.replace("/dashboard/default");
  }, [access, allowed, router]);

  if (!allowed) return null;
  return <>{children}</>;
}
