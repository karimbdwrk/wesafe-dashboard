"use client";

import { useMemo, useState } from "react";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Segmented, Surface } from "@/app/(main)/dashboard/_components/space-ui";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

/** Offres créées et candidatures reçues, mois par mois. */

const chartConfig = {
  jobs: { label: "Offres créées", color: "var(--chart-1)" },
  applications: { label: "Candidatures", color: "var(--chart-2)" },
};

const PERIODS = [
  { key: "6", label: "6 mois" },
  { key: "12", label: "12 mois" },
];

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

export function ActivityChart({ jobs, applications }) {
  const [period, setPeriod] = useState("6");

  const series = useMemo(() => {
    const months = lastMonths(Number(period));
    const byKey = Object.fromEntries(months.map((m) => [m.key, { ...m, jobs: 0, applications: 0 }]));
    for (const j of jobs) {
      const m = byKey[j.created_at?.slice(0, 7)];
      if (m) m.jobs += 1;
    }
    for (const a of applications) {
      const m = byKey[a.created_at?.slice(0, 7)];
      if (m) m.applications += 1;
    }
    return months.map((m) => byKey[m.key]);
  }, [jobs, applications, period]);

  const totalJobs = series.reduce((n, m) => n + m.jobs, 0);
  const totalApps = series.reduce((n, m) => n + m.applications, 0);

  return (
    <Surface
      title="Activité"
      description={`${totalJobs.toLocaleString("fr-FR")} offre${totalJobs > 1 ? "s" : ""} créée${totalJobs > 1 ? "s" : ""} et ${totalApps.toLocaleString("fr-FR")} candidature${totalApps > 1 ? "s" : ""} sur ${period} mois`}
      action={<Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />}
    >
      <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
        <AreaChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Area
            dataKey="applications"
            type="monotone"
            stroke="var(--color-applications)"
            fill="var(--color-applications)"
            fillOpacity={0.12}
            strokeWidth={2}
          />
          <Area
            dataKey="jobs"
            type="monotone"
            stroke="var(--color-jobs)"
            fill="var(--color-jobs)"
            fillOpacity={0.12}
            strokeWidth={2}
          />
        </AreaChart>
      </ChartContainer>
    </Surface>
  );
}
