"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";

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
        router.replace(`/auth/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }

      const { data } = await supabase.from("training_centers").select("id").eq("id", user.id).maybeSingle();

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
