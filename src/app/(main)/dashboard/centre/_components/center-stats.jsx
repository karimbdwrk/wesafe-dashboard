"use client";

import { useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { Lock } from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { SectionTitle, Surface } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { centerHasStats } from "@/constants/centerPlans";
import { supabase } from "@/lib/supabase/supabaseClient";

import { RecyclingReach } from "./recycling-reach";

/**
 * Statistiques de l'accueil centre (miroir de wesafe-app/components/HomeChartsCenter.jsx) :
 * courbe des demandes d'inscription par mois, formations en ligne et inscrits
 * confirmés (demandes en attente et remplissage sont déjà en tête de l'accueil). Réservé aux
 * offres Plus et Premium ; en Standard, encart qui renvoie vers les offres.
 * La RLS limite les données au centre connecté.
 */

const PERIODS = [
  { value: "3", label: "3 mois" },
  { value: "6", label: "6 mois" },
  { value: "12", label: "12 mois" },
];

const chartConfig = {
  requests: { label: "Demandes", color: "var(--chart-1)" },
  confirmed: { label: "Confirmées", color: "var(--chart-2)" },
};

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
const monthKey = (iso) => (iso ? iso.slice(0, 7) : null);

/** Les `count` derniers mois, du plus ancien au plus récent : [{ key: "2026-12", label: "déc." }]. */
function lastMonths(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1);
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("fr-FR", { month: "short" }),
    };
  });
}

function LockedStats() {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-xs sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <Lock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p className="font-semibold">Statistiques disponibles en Plus et Premium</p>
          <p className="text-muted-foreground text-sm">
            Suivez vos demandes d&apos;inscription, le remplissage de vos sessions et vos inscrits confirmés, mois par
            mois.
          </p>
        </div>
      </div>
      <Button asChild size="sm" className="rounded-full">
        <Link href="/dashboard/abonnement-centre">Voir les offres</Link>
      </Button>
    </div>
  );
}

export function CenterStats({ centerId, plan }) {
  const unlocked = centerHasStats(plan);
  const [loading, setLoading] = useState(true);
  const [trainings, setTrainings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [period, setPeriod] = useState("6");

  useEffect(() => {
    if (!unlocked || !centerId) return;
    async function load() {
      const [trainingsRes, bookingsRes] = await Promise.all([
        supabase.from("trainings").select("id, status, is_publishable").eq("center_id", centerId),
        supabase.from("training_bookings").select("id, status, created_at, status_changed_at"),
      ]);
      if (trainingsRes.error) console.warn("Stats centre (formations) :", trainingsRes.error);
      if (bookingsRes.error) console.warn("Stats centre (réservations) :", bookingsRes.error);
      setTrainings(trainingsRes.data ?? []);
      setBookings(bookingsRes.data ?? []);
      setLoading(false);
    }
    load();
  }, [unlocked, centerId]);

  const kpis = useMemo(
    () => ({
      online: trainings.filter((t) => t.status === "published" && t.is_publishable).length,
      confirmed: bookings.filter((b) => b.status === "confirmed").length,
    }),
    [trainings, bookings],
  );

  const series = useMemo(() => {
    const months = lastMonths(Number(period));
    const byKey = Object.fromEntries(months.map((m) => [m.key, { ...m, requests: 0, confirmed: 0 }]));
    for (const b of bookings) {
      const req = byKey[monthKey(b.created_at)];
      if (req) req.requests += 1;
      if (b.status === "confirmed") {
        const conf = byKey[monthKey(b.status_changed_at ?? b.created_at)];
        if (conf) conf.confirmed += 1;
      }
    }
    return months.map((m) => byKey[m.key]);
  }, [bookings, period]);

  const totalRequests = series.reduce((acc, m) => acc + m.requests, 0);
  const totalConfirmed = series.reduce((acc, m) => acc + m.confirmed, 0);

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle>Statistiques</SectionTitle>

      {!unlocked ? (
        <LockedStats />
      ) : loading ? (
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
      ) : (
        <Surface
          title="Demandes d'inscription"
          description={`${plural(totalRequests, "demande")}, dont ${plural(totalConfirmed, "confirmation")} sur la période`}
          action={
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={period}
              onValueChange={(v) => v && setPeriod(v)}
            >
              {PERIODS.map((p) => (
                <ToggleGroupItem key={p.value} value={p.value} className="px-3">
                  {p.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          }
        >
          <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
            <div className="flex flex-col">
              <dt className="text-muted-foreground text-xs">Formations en ligne</dt>
              <dd className="font-semibold text-xl tabular-nums">{kpis.online}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-muted-foreground text-xs">Inscrits confirmés, toutes sessions</dt>
              <dd className="font-semibold text-xl tabular-nums">{kpis.confirmed}</dd>
            </div>
          </dl>
          <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
            <AreaChart data={series}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area
                dataKey="requests"
                type="monotone"
                stroke="var(--color-requests)"
                fill="var(--color-requests)"
                fillOpacity={0.15}
                strokeWidth={2}
              />
              <Area
                dataKey="confirmed"
                type="monotone"
                stroke="var(--color-confirmed)"
                fill="var(--color-confirmed)"
                fillOpacity={0.15}
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        </Surface>
      )}
      {unlocked && <RecyclingReach plan={plan} />}
    </section>
  );
}
