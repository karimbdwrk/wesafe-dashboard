"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { BellRing } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase/supabaseClient";

/*
 * Recyclages ciblés (offre Premium) : nombre de candidats prévenus d'une de vos
 * sessions de recyclage, sans jamais savoir lesquels (RPC
 * center_recycling_alert_stats, migration 20270210090000 de l'app). En Plus :
 * encart qui présente l'avantage Premium. Avant la migration : rien n'est affiché.
 */

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

export function RecyclingReach({ plan }) {
  const premium = plan === "center_premium";
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!premium) return;
    supabase.rpc("center_recycling_alert_stats").then(({ data, error }) => {
      if (error) return console.warn("Recyclages ciblés :", error.message);
      setStats(Array.isArray(data) ? data[0] : data);
    });
  }, [premium]);

  if (premium && !stats) return null;

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <BellRing className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">Recyclages ciblés</p>
          {premium ? (
            <p className="text-muted-foreground text-sm">
              {stats.total === 0
                ? "Aucun candidat prévenu pour l'instant. Dès qu'une carte CNAPS, un SSIAP ou un SST arrive à échéance dans votre région, vos sessions de recyclage ouvertes lui sont signalées."
                : `Vos sessions ont été signalées à ${plural(stats.total, "candidat")} dont la carte ou le certificat arrive à échéance, dont ${stats.last_30_days} ces 30 derniers jours. Leur identité n'est jamais transmise.`}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              Avec Premium, vos sessions de recyclage sont signalées aux candidats de votre région dont la carte CNAPS,
              le SSIAP ou le SST arrive à échéance.
            </p>
          )}
        </div>
      </div>
      {premium ? (
        stats.total > 0 && (
          <div className="flex shrink-0 gap-6 sm:pr-2">
            <div className="flex flex-col">
              <span className="font-semibold text-xl tabular-nums">{stats.last_30_days}</span>
              <span className="text-muted-foreground text-xs">30 derniers jours</span>
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-xl tabular-nums">{stats.total}</span>
              <span className="text-muted-foreground text-xs">au total</span>
            </div>
          </div>
        )
      ) : (
        <Button asChild size="sm" variant="outline" className="rounded-full">
          <Link href="/dashboard/abonnement-centre">Voir Premium</Link>
        </Button>
      )}
    </div>
  );
}
