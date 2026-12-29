"use client";

import { useEffect, useState } from "react";

import { getWithAuth } from "@/lib/supabase/auth-fetch";
import { formatDate } from "@/lib/training/training";

import { InfoList } from "../../users/_components/users-browser";

/*
 * Recyclages ciblés dans la fiche admin d'un centre : combien de candidats ont
 * été prévenus d'une de ses sessions (route /api/admin/recycling, mêmes
 * chiffres que le compteur de l'accueil du centre). Les alertes ne partent que
 * pour les centres Premium ; un centre qui a quitté Premium garde son historique.
 */
export function RecyclingStats({ centerId, plan }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let alive = true;
    setStats(null);
    getWithAuth(`/api/admin/recycling?center=${centerId}`)
      .then((res) => (res.ok ? res.json() : { available: false }))
      .catch(() => ({ available: false }))
      .then((data) => alive && setStats(data));
    return () => {
      alive = false;
    };
  }, [centerId]);

  const premium = plan === "center_premium";
  if (!stats) return <p className="text-muted-foreground text-sm">Chargement…</p>;
  if (!stats.available) return <p className="text-muted-foreground text-sm">Compteur indisponible.</p>;

  return (
    <div className="flex flex-col gap-2">
      <InfoList
        rows={[
          ["Candidats prévenus", String(stats.total)],
          ["Ces 30 derniers jours", String(stats.last_30_days)],
          ["Dernière alerte", stats.last_sent_at ? formatDate(stats.last_sent_at) : "Aucune"],
        ]}
      />
      <p className="text-muted-foreground text-xs">
        {premium
          ? "Alertes envoyées aux candidats de la région dont la carte arrive à échéance, quand une session de recyclage du centre est ouverte. Le centre voit les mêmes chiffres, jamais les candidats."
          : "Réservé à l'offre Premium : le centre n'est pas signalé aux candidats tant qu'il n'y est pas abonné."}
      </p>
    </div>
  );
}
