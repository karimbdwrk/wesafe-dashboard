"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ChevronDown, LayoutDashboard, LogOut } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { fetchAccountIdentity } from "@/lib/supabase/account-identity";
import { LOGO_EVENT } from "@/lib/supabase/logo";
import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie } from "@/lib/supabase/user-role";
import { cn } from "@/lib/utils";

function initials(name) {
  return (name || "")
    .split(/[\s@.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/**
 * Identité du compte connecté pour l'en-tête du site : null tant qu'elle charge
 * ou sans rôle. Suit les changements de session et de logo.
 */
export function useAccountIdentity(session) {
  const [identity, setIdentity] = useState(null);
  const userId = session?.user?.id;

  // biome-ignore lint/correctness/useExhaustiveDependencies: ne recharger qu'au changement de compte (pas à chaque rafraîchissement du jeton)
  useEffect(() => {
    if (!session?.user) {
      setIdentity(null);
      return;
    }
    let cancelled = false;
    fetchAccountIdentity(session.user)
      .then((id) => !cancelled && setIdentity(id))
      .catch(() => !cancelled && setIdentity(null));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Logo changé depuis l'espace entreprise ou centre : mise à jour immédiate
  useEffect(() => {
    const onLogo = (e) => setIdentity((cur) => (cur?.kind === "organization" ? { ...cur, avatarUrl: e.detail } : cur));
    window.addEventListener(LOGO_EVENT, onLogo);
    return () => window.removeEventListener(LOGO_EVENT, onLogo);
  }, []);

  return identity;
}

/** Avatar rond (personne) ou logo carré arrondi (structure), initiales en repli. */
export function AccountAvatar({ identity, className }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const src = identity?.avatarUrl && identity.avatarUrl !== failedUrl ? identity.avatarUrl : null;
  const organization = identity?.kind === "organization";
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center overflow-hidden font-semibold text-[0.6875rem] text-primary",
        organization ? "rounded-[28%]" : "rounded-full",
        src ? (organization ? "border border-border/60 bg-white" : "bg-muted") : "bg-primary/10",
        !identity && "animate-pulse bg-muted",
        className,
      )}
      aria-hidden="true"
    >
      {src ? (
        // biome-ignore lint/performance/noImgElement: image hébergée sur Supabase Storage, domaine non déclaré pour next/image
        <img src={src} alt="" className="size-full object-cover" onError={() => setFailedUrl(src)} />
      ) : (
        identity && initials(identity.name)
      )}
    </span>
  );
}

async function signOut(router) {
  await supabase.auth.signOut({ scope: "local" });
  clearUserRoleCookie();
  router.push("/");
}

/** Bureau : pastille avatar + nom, menu « Mon espace » / « Se déconnecter ». */
export function AccountMenu({ identity }) {
  const router = useRouter();
  const name = identity?.name ?? "Mon compte";

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="group flex max-w-[14rem] items-center gap-2 rounded-full py-1 pr-2.5 pl-1 outline-none transition-colors duration-150 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/10 active:duration-0 data-[state=open]:bg-foreground/5"
        aria-label={`Compte : ${name}`}
      >
        <AccountAvatar identity={identity} />
        <span className="truncate font-medium text-[0.875rem] tracking-[-0.005em]">{name}</span>
        <ChevronDown
          className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-2xl p-1.5">
        <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2 font-normal">
          <AccountAvatar identity={identity} className="size-9 text-xs" />
          <span className="grid min-w-0 leading-tight">
            <span className="truncate font-medium text-sm">{name}</span>
            {identity && <span className="truncate text-muted-foreground text-xs">{identity.spaceLabel}</span>}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="rounded-lg">
          <Link href={identity?.home ?? "/dashboard/default"}>
            <LayoutDashboard aria-hidden="true" />
            Mon espace
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem className="rounded-lg" onSelect={() => signOut(router)}>
          <LogOut aria-hidden="true" />
          Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Menu mobile : ligne avatar + nom vers l'espace, puis déconnexion. */
export function AccountMobile({ identity, onNavigate }) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-1">
      <Link
        href={identity?.home ?? "/dashboard/default"}
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-xl px-2 py-2 active:bg-foreground/5"
      >
        <AccountAvatar identity={identity} className="size-9 text-xs" />
        <span className="grid min-w-0 leading-tight">
          <span className="truncate font-medium text-[0.9375rem]">{identity?.name ?? "Mon compte"}</span>
          <span className="truncate text-muted-foreground text-xs">Mon espace</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          signOut(router);
        }}
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-muted-foreground text-sm active:bg-foreground/5"
      >
        <LogOut className="size-4" aria-hidden="true" />
        Se déconnecter
      </button>
    </div>
  );
}
