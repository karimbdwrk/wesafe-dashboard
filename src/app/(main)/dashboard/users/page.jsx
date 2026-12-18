"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { loadAdminAccess } from "@/lib/admin-access";
import { canOpenPath } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";

import { ChartAreaInteractive } from "./_components/chart-area-interactive";
import { DataTable } from "./_components/data-table";

export default function Page() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [companiesData, setCompaniesData] = useState([]);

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
      if (!canOpenPath(await loadAdminAccess(), "/dashboard/users")) {
        router.replace("/dashboard/default");
        return;
      }

      setIsAuthorized(true);

      const [{ data: profilesData, error: profilesError }, { data: companies, error: companiesError }] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("*, signature_status, signature_url")
            .order("created_at", { ascending: false }),
          supabase.from("companies").select("*"),
        ]);
      if (!profilesError) setProfiles(profilesData ?? []);
      if (!companiesError) setCompaniesData(companies ?? []);
    }
    init();
  }, [router]);

  if (!isAuthorized) return null;

  return (
    <div className="@container/main mx-auto flex w-full max-w-7xl flex-col gap-10 pb-10">
      {/* En-tête, filtres, liste et fiche ; les dialogues de décision sont dans DataTable */}
      <DataTable data={profiles} companies={companiesData} />
      <ChartAreaInteractive />
    </div>
  );
}
