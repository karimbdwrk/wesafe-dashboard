"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Loader2, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/lib/supabase/supabaseClient";
import { CENTER_PLAN_LABELS, CENTER_STATUS, fetchCategoryLabels } from "@/lib/training/training";

const MONTHS = 6;

const chartConfig = {
  confirmed: { label: "Confirmées", color: "var(--chart-2)" },
  pending: { label: "En attente", color: "var(--chart-3)" },
  lost: { label: "Refusées / annulées", color: "var(--chart-5)" },
};

const todayISO = () => new Date().toISOString().slice(0, 10);

/** Nombre de lignes d'une requête (sans les charger). */
async function count(table, filter = (q) => q) {
  const { count: n, error } = await filter(supabase.from(table).select("*", { count: "exact", head: true }));
  if (error) throw error;
  return n ?? 0;
}

/** Clés « AAAA-MM » des derniers mois, du plus ancien au plus récent. */
function lastMonths(n) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" }),
    };
  });
}

async function loadStats() {
  const since = new Date();
  since.setMonth(since.getMonth() - (MONTHS - 1), 1);
  since.setHours(0, 0, 0, 0);

  const [
    centers,
    trainers,
    verifiedSpecialties,
    pendingSpecialties,
    publishedTrainings,
    publishableTrainings,
    draftTrainings,
    sessions,
    bookings,
    publishedOffers,
    applications,
    labels,
  ] = await Promise.all([
    supabase.from("training_centers").select("status, subscription_status"),
    count("trainers"),
    count("trainer_category_status", (q) => q.eq("status", "verified")),
    count("trainer_category_status", (q) => q.eq("status", "pending")),
    count("trainings", (q) => q.eq("status", "published")),
    count("trainings", (q) => q.eq("status", "published").eq("is_publishable", true)),
    count("trainings", (q) => q.eq("status", "draft")),
    supabase
      .from("training_sessions")
      .select("capacity, seats_taken")
      .eq("status", "scheduled")
      .gte("end_date", todayISO()),
    supabase
      .from("training_bookings")
      .select("status, created_at, training_sessions(trainings(category_code))")
      .gte("created_at", since.toISOString()),
    count("trainer_job_offers", (q) => q.eq("status", "published")),
    count("trainer_job_applications"),
    fetchCategoryLabels(),
  ]);

  for (const res of [centers, sessions, bookings]) if (res.error) throw res.error;

  return {
    centers: centers.data ?? [],
    trainers,
    verifiedSpecialties,
    pendingSpecialties,
    publishedTrainings,
    publishableTrainings,
    draftTrainings,
    sessions: sessions.data ?? [],
    bookings: bookings.data ?? [],
    publishedOffers,
    applications,
    labels: labels ?? {},
  };
}

function Kpi({ label, value, hint }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="font-semibold text-2xl tabular-nums">{value}</CardTitle>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </CardHeader>
    </Card>
  );
}

export default function TrainingStatsPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStats(await loadStats());
    } catch (e) {
      console.error("[formation/statistiques]", e);
      toast.error("Chargement des statistiques impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const derived = useMemo(() => {
    if (!stats) return null;
    const byStatus = (status) => stats.centers.filter((c) => c.status === status).length;
    const verified = stats.centers.filter((c) => c.status === "verified");
    const capacity = stats.sessions.reduce((a, s) => a + (s.capacity || 0), 0);
    const taken = stats.sessions.reduce((a, s) => a + (s.seats_taken || 0), 0);

    const months = lastMonths(MONTHS).map((m) => ({ ...m, confirmed: 0, pending: 0, lost: 0 }));
    const monthByKey = Object.fromEntries(months.map((m) => [m.key, m]));
    const byCategory = {};
    for (const b of stats.bookings) {
      const month = monthByKey[b.created_at.slice(0, 7)];
      if (month) {
        if (b.status === "confirmed") month.confirmed += 1;
        else if (b.status === "pending") month.pending += 1;
        else month.lost += 1;
      }
      const code = b.training_sessions?.trainings?.category_code;
      if (!code) continue;
      byCategory[code] ??= { code, total: 0, confirmed: 0 };
      byCategory[code].total += 1;
      if (b.status === "confirmed") byCategory[code].confirmed += 1;
    }

    return {
      centerStatus: Object.keys(CENTER_STATUS).map((s) => ({ status: s, n: byStatus(s) })),
      plans: Object.keys(CENTER_PLAN_LABELS).map((p) => ({
        plan: p,
        n: verified.filter((c) => c.subscription_status === p).length,
      })),
      verifiedCount: verified.length,
      pendingCount: byStatus("pending"),
      occupancy: capacity ? Math.round((taken / capacity) * 100) : 0,
      capacity,
      taken,
      months,
      totalBookings: stats.bookings.length,
      confirmedBookings: stats.bookings.filter((b) => b.status === "confirmed").length,
      topCategories: Object.values(byCategory)
        .sort((a, b) => b.total - a.total)
        .slice(0, 8),
    };
  }, [stats]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Statistiques formation</h1>
          <p className="text-muted-foreground text-sm">Centres, formateurs, catalogue et réservations.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Actualiser
        </Button>
      </div>

      {!stats || !derived ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi
              label="Centres vérifiés"
              value={derived.verifiedCount}
              hint={`${derived.pendingCount} en attente de validation`}
            />
            <Kpi
              label="Formateurs inscrits"
              value={stats.trainers}
              hint={`${stats.verifiedSpecialties} spécialités vérifiées · ${stats.pendingSpecialties} en attente`}
            />
            <Kpi
              label="Formations en ligne"
              value={stats.publishableTrainings}
              hint={`${stats.publishedTrainings - stats.publishableTrainings} publiées mais masquées · ${stats.draftTrainings} brouillons`}
            />
            <Kpi
              label="Remplissage des sessions à venir"
              value={`${derived.occupancy} %`}
              hint={`${derived.taken} / ${derived.capacity} places · ${stats.sessions.length} sessions`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Réservations par mois</CardTitle>
                <CardDescription>
                  {derived.totalBookings} réservation{derived.totalBookings > 1 ? "s" : ""} sur {MONTHS} mois, dont{" "}
                  {derived.confirmedBookings} confirmée{derived.confirmedBookings > 1 ? "s" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
                  <BarChart data={derived.months}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="confirmed" stackId="a" fill="var(--color-confirmed)" />
                    <Bar dataKey="pending" stackId="a" fill="var(--color-pending)" />
                    <Bar dataKey="lost" stackId="a" fill="var(--color-lost)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Centres</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <ul className="space-y-1.5">
                    {derived.centerStatus.map(({ status, n }) => (
                      <li key={status} className="flex justify-between">
                        <span className="text-muted-foreground">{CENTER_STATUS[status]?.label ?? status}</span>
                        <span className="font-medium tabular-nums">{n}</span>
                      </li>
                    ))}
                  </ul>
                  <div>
                    <p className="mb-1.5 text-muted-foreground text-xs uppercase tracking-wider">
                      Offres des centres vérifiés
                    </p>
                    <ul className="space-y-1.5">
                      {derived.plans.map(({ plan, n }) => (
                        <li key={plan} className="flex justify-between">
                          <span className="text-muted-foreground">{CENTER_PLAN_LABELS[plan]}</span>
                          <span className="font-medium tabular-nums">{n}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Recrutement de formateurs</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5 text-sm">
                  <p className="flex justify-between">
                    <span className="text-muted-foreground">Offres publiées</span>
                    <span className="font-medium tabular-nums">{stats.publishedOffers}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-muted-foreground">Candidatures reçues</span>
                    <span className="font-medium tabular-nums">{stats.applications}</span>
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Formations les plus réservées</CardTitle>
              <CardDescription>Par catégorie, sur les {MONTHS} derniers mois</CardDescription>
            </CardHeader>
            <CardContent>
              {derived.topCategories.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucune réservation sur la période.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Catégorie</TableHead>
                      <TableHead className="text-right">Réservations</TableHead>
                      <TableHead className="text-right">Confirmées</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {derived.topCategories.map((c) => (
                      <TableRow key={c.code}>
                        <TableCell>{stats.labels[c.code] ?? c.code}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.total}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.confirmed}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
