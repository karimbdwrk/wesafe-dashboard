"use client";

import { useMemo, useState } from "react";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Segmented, Surface } from "@/app/(main)/dashboard/_components/space-ui";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

import { REVENUE_CATEGORIES, revenueCategory } from "./revenue";

/** Revenus encaissés par mois, empilés par catégorie, avec la répartition de la période. */

// Teintes distinctes (les --chart-* du thème sont toutes des bleus), lisibles en clair et en sombre
export const CATEGORY_COLORS = {
  subscriptions: "oklch(0.6 0.19 262)",
  credits: "oklch(0.78 0.15 75)",
  sponsorships: "oklch(0.66 0.2 340)",
  centers: "oklch(0.7 0.14 165)",
};
const KEYS = Object.keys(REVENUE_CATEGORIES);
const chartConfig = Object.fromEntries(
  KEYS.map((k) => [k, { label: REVENUE_CATEGORIES[k], color: CATEGORY_COLORS[k] }]),
);

const PERIODS = [
  { key: "6", label: "6 mois" },
  { key: "12", label: "12 mois" },
];

export const eur = (n, digits = 0) =>
  (Number(n) || 0).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

function lastMonths(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1);
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("fr-FR", { month: "short" }),
      long: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
    };
  });
}

export function RevenueChart({ transactions }) {
  const [period, setPeriod] = useState("6");

  const { series, totals, total } = useMemo(() => {
    const months = lastMonths(Number(period));
    const byKey = Object.fromEntries(
      months.map((m) => [m.key, { ...m, ...Object.fromEntries(KEYS.map((k) => [k, 0])) }]),
    );
    const totals = Object.fromEntries(KEYS.map((k) => [k, 0]));
    for (const t of transactions) {
      const cat = revenueCategory(t);
      const m = cat && byKey[t.created_at?.slice(0, 7)];
      if (!m) continue;
      const amount = Number(t.amount) || 0;
      m[cat] += amount;
      totals[cat] += amount;
    }
    return {
      series: months.map((m) => byKey[m.key]),
      totals,
      total: Object.values(totals).reduce((a, b) => a + b, 0),
    };
  }, [transactions, period]);

  return (
    <Surface
      title="Revenus"
      description={`${eur(total)} encaissés sur ${period} mois`}
      action={<Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
          <BarChart data={series} margin={{ left: 0, right: 4, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={52}
              tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10} k€` : `${v} €`)}
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.long ?? ""}
                  formatter={(value, name, item) => (
                    <div className="flex w-full items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: item.color }} />
                      <span className="flex-1 text-muted-foreground">{REVENUE_CATEGORIES[name] ?? name}</span>
                      <span className="font-medium tabular-nums">{eur(value, 2)}</span>
                    </div>
                  )}
                />
              }
            />
            {/* className passe au contenu de la légende (Recharts le recopie) : retour à la ligne sur mobile */}
            <ChartLegend content={<ChartLegendContent />} className="flex-wrap gap-y-1.5 lg:hidden" />
            {KEYS.map((k, i) => (
              <Bar
                key={k}
                dataKey={k}
                stackId="revenue"
                fill={`var(--color-${k})`}
                radius={i === KEYS.length - 1 ? [6, 6, 0, 0] : 0}
                maxBarSize={48}
              />
            ))}
          </BarChart>
        </ChartContainer>

        <div className="flex flex-col gap-3 max-lg:hidden">
          <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">Répartition</h3>
          <ul className="flex flex-col gap-3.5">
            {KEYS.map((k) => {
              const pct = total ? Math.round((totals[k] / total) * 100) : 0;
              return (
                <li key={k} className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-2 text-sm">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: CATEGORY_COLORS[k] }} />
                    <span className="flex-1 truncate">{REVENUE_CATEGORIES[k]}</span>
                    <span className="font-medium tabular-nums">{eur(totals[k])}</span>
                  </span>
                  <span className="block h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${pct}%`, background: CATEGORY_COLORS[k] }}
                    />
                  </span>
                  <span className="text-muted-foreground text-xs tabular-nums">{pct} % du total</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Surface>
  );
}
