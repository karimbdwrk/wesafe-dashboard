"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { PageSkeleton } from "@/app/(main)/dashboard/_components/space-ui";
import { loadAdminAccess } from "@/lib/admin-access";
import { canOpenPath } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";

import { JobsAdmin } from "./_components/jobs-admin";

export default function Page() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    async function init() {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) {
        // Session absente ou expirée : reconnexion, puis retour sur la page
        router.replace("/");
        return;
      }
      // Droit « Voir » sur la rubrique (super admin : toujours)
      if (!canOpenPath(await loadAdminAccess(), "/dashboard/jobs")) {
        router.replace("/dashboard/default");
        return;
      }
      setIsAuthorized(true);
    }
    init();
  }, [router]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col pb-10">
      {isAuthorized ? <JobsAdmin /> : <PageSkeleton />}
    </div>
  );
}
