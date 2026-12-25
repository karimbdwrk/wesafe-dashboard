"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { loadAdminAccess } from "@/lib/admin-access";
import { canOpenPath } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";

import { ChartAreaInteractive } from "./chart-area-interactive";
import { DataTable } from "./data-table";

const KIND = {
  profiles: {
    path: "/dashboard/candidats",
    load: () => supabase.from("profiles").select("*").order("created_at", { ascending: false }),
  },
  companies: {
    path: "/dashboard/entreprises",
    load: () => supabase.from("companies").select("*").order("created_at", { ascending: false }),
  },
};

/**
 * Page back-office d'un type de comptes (Candidats ou Entreprises) : liste,
 * filtre « En attente », fiche et décisions de validation. Les centres ont
 * leur page dans formation/centres.
 */
export function AccountsPage({ kind }) {
  const router = useRouter();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    async function init() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) {
        router.replace("/");
        return;
      }
      // Droit « Voir » sur la rubrique (super admin : toujours)
      if (!canOpenPath(await loadAdminAccess(), KIND[kind].path)) {
        router.replace("/dashboard/default");
        return;
      }
      const { data, error } = await KIND[kind].load();
      setRows(error ? [] : (data ?? []));
    }
    init();
  }, [router, kind]);

  if (rows === null) return null;

  return (
    <div className="@container/main mx-auto flex w-full max-w-7xl flex-col gap-10 pb-10">
      {/* En-tête, filtres, liste et fiche ; les dialogues de décision sont dans DataTable */}
      {kind === "companies" ? (
        <DataTable kind="companies" companies={rows} />
      ) : (
        <DataTable kind="profiles" data={rows} />
      )}
      {kind === "profiles" && <ChartAreaInteractive />}
    </div>
  );
}
