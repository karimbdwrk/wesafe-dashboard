"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { FileText, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie, detectUserRole, homeForRole, setUserRoleCookie } from "@/lib/supabase/user-role";
import { centerLockMessage, isCenterPathLocked, isCenterVerified } from "@/lib/training/center";

/**
 * Réserve une page aux centres de formation (ligne dans training_centers).
 * Tant que le centre n'est pas validé, seules les pages de validation (accueil,
 * fiche, documents) s'affichent : les autres montrent un écran verrouillé.
 */
export function CenterGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    async function check() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        clearUserRoleCookie();
        router.replace(`/auth/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }

      const { data } = await supabase.from("training_centers").select("id, status").eq("id", user.id).maybeSingle();

      if (!data) {
        // Cookie user_role périmé (autre compte connecté depuis) : on le recalcule,
        // sinon le middleware renverrait ici en boucle.
        const role = await detectUserRole(user.id);
        if (role && role !== "deleted") setUserRoleCookie(role);
        else clearUserRoleCookie();
        router.replace(role && role !== "deleted" ? homeForRole(role) : "/dashboard/default");
        return;
      }

      setUserRoleCookie("center");
      setStatus(data.status);
    }

    check();
  }, [router]);

  if (!status) return null;

  if (isCenterPathLocked(pathname, isCenterVerified({ status }))) return <CenterLocked status={status} />;

  return <>{children}</>;
}

function CenterLocked({ status }: { status: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
        <Lock className="size-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <h1 className="font-bold text-xl tracking-tight">Disponible après la validation de votre centre</h1>
      <p className="text-muted-foreground text-sm leading-relaxed">{centerLockMessage(status)}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild>
          <Link href="/dashboard/centre/documents">
            <FileText className="mr-1.5 size-4" aria-hidden="true" />
            Mes documents légaux
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/centre">Retour à l'accueil</Link>
        </Button>
      </div>
    </div>
  );
}
