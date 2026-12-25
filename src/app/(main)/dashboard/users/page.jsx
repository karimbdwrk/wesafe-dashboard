"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

/**
 * Ancienne page « Utilisateurs », séparée en Candidats et Entreprises : les
 * anciens liens (?candidat=<id>, ?entreprise=<id>, ?onglet=entreprises,
 * ?filtre=en-attente) mènent à la bonne page.
 */
export default function LegacyUsersPage() {
  const router = useRouter();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const companyId = params.get("entreprise");
    const companies = companyId || params.get("onglet") === "entreprises";
    const next = new URLSearchParams();
    const id = companyId || params.get("candidat");
    if (id) next.set("id", id);
    if (params.get("filtre")) next.set("filtre", params.get("filtre"));
    const query = next.toString();
    router.replace(`/dashboard/${companies ? "entreprises" : "candidats"}${query ? `?${query}` : ""}`);
  }, [router]);
  return null;
}
