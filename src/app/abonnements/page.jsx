"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

import { Loader2 } from "lucide-react";

import { supabase } from "@/lib/supabase/supabaseClient";
import { detectUserRole } from "@/lib/supabase/user-role";

/**
 * Point d'entrée « choisir une offre », ouvert par l'app
 * (`/abonnements`, `/abonnements?account=center`).
 * Redirige vers la facturation du type de compte, ou vers les tarifs publics.
 */
export default function AbonnementsPage() {
  const router = useRouter();

  useEffect(() => {
    async function route() {
      const isCenterLink = new URLSearchParams(window.location.search).get("account") === "center";
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace(isCenterLink ? "/auth/login?next=%2Fdashboard%2Fabonnement-centre" : "/tarifs");
        return;
      }

      const role = await detectUserRole(user.id);
      if (role === "center") router.replace("/dashboard/abonnement-centre");
      else if (role === "company") router.replace("/dashboard/billing");
      else router.replace("/tarifs");
    }
    route();
  }, [router]);

  return (
    <output className="flex min-h-dvh items-center justify-center gap-2 text-muted-foreground text-sm">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      Chargement des offres…
    </output>
  );
}
