"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { loadAdminAccess } from "@/lib/admin-access";
import { canOpenPath } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";

import { BlogAdmin } from "./_components/blog-admin";

export default function BlogAdminPage() {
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
      if (!canOpenPath(await loadAdminAccess(), "/dashboard/blog")) {
        router.replace("/dashboard/default");
        return;
      }
      setIsAuthorized(true);
    }
    init();
  }, [router]);

  if (!isAuthorized) return null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col pb-10">
      <BlogAdmin />
    </div>
  );
}
