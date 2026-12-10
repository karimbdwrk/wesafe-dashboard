"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie, detectUserRole, homeForRole, setUserRoleCookie } from "@/lib/supabase/user-role";

/**
 * Pages d'activité réservées aux centres validés (comme dans l'app) : accueil,
 * fiche, documents et abonnement restent accessibles avant la validation.
 */
const VERIFIED_ONLY = [
  "/dashboard/centre/formations",
  "/dashboard/centre/reservations",
  "/dashboard/centre/formateurs",
  "/dashboard/centre/recrutement",
];

/** Encart affiché à la place d'une page d'activité tant que le centre n'est pas validé. */
function AwaitingValidation() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-xl border bg-card p-8 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
        <Lock className="size-5" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-1">
        <h1 className="font-semibold text-lg">Disponible après la validation</h1>
        <p className="text-muted-foreground text-sm">
          Formations, réservations et formateurs s&apos;ouvrent dès que notre équipe a vérifié votre centre. Envoyez vos
          documents légaux si ce n&apos;est pas déjà fait.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild size="sm">
          <Link href="/dashboard/centre/documents">Mes documents</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href="/dashboard/centre">Accueil</Link>
        </Button>
      </div>
    </div>
  );
}

/** Réserve une page aux centres de formation (ligne dans training_centers). */
export function CenterGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);
  const [verified, setVerified] = useState(false);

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
      setVerified(data.status === "verified");
      setAllowed(true);
    }

    check();
  }, [router]);

  if (!allowed) return null;

  if (!verified && VERIFIED_ONLY.some((p) => pathname?.startsWith(p))) return <AwaitingValidation />;

  return <>{children}</>;
}
