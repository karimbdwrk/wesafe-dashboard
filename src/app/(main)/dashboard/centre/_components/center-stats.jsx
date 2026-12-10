"use client";

import { useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { BookOpen, ChartPie, Inbox, Lock, UserCheck } from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

/**
 * Statistiques de l'accueil centre (miroir de wesafe-app/components/HomeChartsCenter.jsx) :
 * 4 chiffres clés et courbe des demandes d'inscription par mois. Réservé aux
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

function Kpi({ icon: Icon, label, value, sub, href }) {
  const body = (
    <div className="flex h-full flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40">
      <span className="flex items-center gap-2 text-muted-foreground text-sm">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </span>
      <span className="font-semibold text-2xl tabular-nums tracking-tight">{value}</span>
      {sub && <span className="text-muted-foreground text-xs">{sub}</span>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function LockedStats() {
  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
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
      <Button asChild size="sm">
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
        supabase
          .from("trainings")
          .select("id, status, is_publishable, training_sessions(id, start_date, capacity, seats_taken, status)")
          .eq("center_id", centerId),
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

  const kpis = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = trainings
      .flatMap((t) => t.training_sessions ?? [])
      .filter((s) => s.status === "scheduled" && s.start_date >= today);
    const capacity = upcoming.reduce((acc, s) => acc + (s.capacity ?? 0), 0);
    const taken = upcoming.reduce((acc, s) => acc + (s.seats_taken ?? 0), 0);
    return {
      online: trainings.filter((t) => t.status === "published" && t.is_publishable).length,
      upcomingSessions: upcoming.length,
      fillRate: capacity ? Math.round((taken / capacity) * 100) : null,
      seatsLeft: capacity - taken,
      pending: bookings.filter((b) => b.status === "pending").length,
      confirmed: bookings.filter((b) => b.status === "confirmed").length,
    };
  }, [trainings, bookings]);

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
      <div>
        <h2 className="font-semibold">Statistiques</h2>
        <p className="text-muted-foreground text-sm">Formations, sessions et inscriptions</p>
      </div>

      {!unlocked ? (
        <LockedStats />
      ) : loading ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
          <div className="h-80 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi
              icon={BookOpen}
              label="Formations en ligne"
              value={kpis.online}
              sub={`${plural(kpis.upcomingSessions, "session")} à venir`}
              href="/dashboard/centre/formations"
            />
            <Kpi
              icon={Inbox}
              label="Demandes à traiter"
              value={kpis.pending}
              sub="En attente de votre réponse"
              href="/dashboard/centre/reservations"
            />
            <Kpi
              icon={ChartPie}
              label="Remplissage"
              value={kpis.fillRate == null ? "—" : `${kpis.fillRate} %`}
              sub={
                kpis.fillRate == null
                  ? "Aucune session à venir"
                  : `${plural(kpis.seatsLeft, "place")} libre${kpis.seatsLeft > 1 ? "s" : ""}`
              }
            />
            <Kpi icon={UserCheck} label="Inscrits confirmés" value={kpis.confirmed} sub="Toutes sessions" />
          </div>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-1.5">
                <CardTitle>Demandes d&apos;inscription</CardTitle>
                <CardDescription>
                  {plural(totalRequests, "demande")}, dont {plural(totalConfirmed, "confirmation")} sur la période
                </CardDescription>
              </div>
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
            </CardHeader>
            <CardContent>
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
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
