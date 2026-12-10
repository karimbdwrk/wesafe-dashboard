"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * Réserve une page aux administrateurs du dashboard (table admins, rôles
 * admin et super_admin). Les RPC et RLS vérifient aussi l'appelant en base
 * (is_wesafe_admin) : ce garde n'évite que d'afficher une page vide.
 */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    async function check() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace(`/auth/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }

      const { data } = await supabase.from("admins").select("role").eq("id", user.id).maybeSingle();

      if (!data) {
        router.replace("/dashboard/default");
        return;
      }

      setAllowed(true);
    }

    check();
  }, [router]);

  if (!allowed) return null;

  return <>{children}</>;
}
