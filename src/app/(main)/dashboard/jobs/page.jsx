"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { PageSkeleton } from "@/app/(main)/dashboard/_components/space-ui";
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
        router.replace(`/auth/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const { data: admin } = await supabase.from("admins").select("role").eq("id", user.id).maybeSingle();
      if (admin?.role !== "super_admin") {
        router.replace("/unauthorized");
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
