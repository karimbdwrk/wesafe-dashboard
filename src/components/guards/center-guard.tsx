"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";
import { clearUserRoleCookie, detectUserRole, homeForRole, setUserRoleCookie } from "@/lib/supabase/user-role";

/** Réserve une page aux centres de formation (ligne dans training_centers). */
export function CenterGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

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

      const { data } = await supabase.from("training_centers").select("id").eq("id", user.id).maybeSingle();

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
      setAllowed(true);
    }

    check();
  }, [router]);

  if (!allowed) return null;

  return <>{children}</>;
}
