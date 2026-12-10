"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";

export function CompanyGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    async function check() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/auth/login");
        return;
      }

      const { data } = await supabase.from("companies").select("id").eq("id", user.id).maybeSingle();

      if (!data) {
        router.replace("/dashboard/default");
        return;
      }

      setAllowed(true);
    }

    check();
  }, [router]);

  if (!allowed) return null;

  // Largeur confortable pour tout l'espace entreprise (listes + détail comprises)
  return <div className="mx-auto w-full max-w-6xl pb-10">{children}</div>;
}
