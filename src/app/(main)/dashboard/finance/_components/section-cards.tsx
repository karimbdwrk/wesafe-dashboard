"use client";

import { useMemo } from "react";

import { TrendingDown, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

import { REVENUE_CATEGORIES, sumRevenue } from "./revenue";

interface Transaction {
  transaction_type: string;
  event_type?: string | null;
  amount?: number | null;
  created_at: string;
  _source?: string;
}

function formatEur(val: number) {
  return val.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
}

function pctChange(curr: number, prev: number) {
  if (prev === 0) return curr > 0 ? 100 : 0;
  return ((curr - prev) / prev) * 100;
}

interface SectionCardsProps {
  transactions: Transaction[];
}

export function SectionCards({ transactions = [] }: SectionCardsProps) {
  const [startOfThisMonth, startOfLastMonth] = useMemo(() => {
    const now = new Date();
    return [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() - 1, 1)];
  }, []);

  const thisMonth = useMemo(
    () => transactions.filter((r) => new Date(r.created_at) >= startOfThisMonth),
    [transactions, startOfThisMonth],
  );
  const lastMonth = useMemo(
    () =>
      transactions.filter((r) => {
        const d = new Date(r.created_at);
        return d >= startOfLastMonth && d < startOfThisMonth;
      }),
    [transactions, startOfLastMonth, startOfThisMonth],
  );

  const kpis = useMemo(
    () => [
      {
        label: "Revenus totaux (mois)",
        curr: sumRevenue(thisMonth),
        prev: sumRevenue(lastMonth),
        sub: "Entreprises + centres de formation",
      },
      {
        label: REVENUE_CATEGORIES.subscriptions,
        curr: sumRevenue(thisMonth, "subscriptions"),
        prev: sumRevenue(lastMonth, "subscriptions"),
        sub: "Standard+ & Premium",
      },
      {
        label: "Crédits, Last Minute & sponsoring",
        curr: sumRevenue(thisMonth, "credits") + sumRevenue(thisMonth, "sponsorships"),
        prev: sumRevenue(lastMonth, "credits") + sumRevenue(lastMonth, "sponsorships"),
        sub: "Packs de crédits, offres unitaires, sponsoring",
      },
      {
        label: REVENUE_CATEGORIES.centers,
        curr: sumRevenue(thisMonth, "centers"),
        prev: sumRevenue(lastMonth, "centers"),
        sub: "Abonnements Plus & Premium",
      },
    ],
    [thisMonth, lastMonth],
  );

  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs sm:grid-cols-2 lg:grid-cols-4 dark:*:data-[slot=card]:from-secondary/60">
      {kpis.map((kpi) => {
        const pct = pctChange(kpi.curr, kpi.prev);
        const up = pct >= 0;
        return (
          <Card key={kpi.label} className="@container/card">
            <CardHeader>
              <CardDescription>{kpi.label}</CardDescription>
              <CardTitle className="font-semibold @[250px]/card:text-3xl text-2xl tabular-nums">
                {formatEur(kpi.curr)}
              </CardTitle>
              <CardAction>
                <Badge variant="outline">
                  {up ? <TrendingUp /> : <TrendingDown />}
                  {pct >= 0 ? "+" : ""}
                  {pct.toFixed(1)}%
                </Badge>
              </CardAction>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1.5 text-sm">
              <div className="line-clamp-1 flex gap-2 font-medium">
                {up ? "En hausse vs mois dernier" : "En baisse vs mois dernier"}
                {up ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
              </div>
              <div className="text-muted-foreground">{kpi.sub}</div>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
