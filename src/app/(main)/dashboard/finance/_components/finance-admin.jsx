"use client";

import { useEffect, useMemo, useState } from "react";

import { PageHeader, PageSkeleton, SearchField, Segmented, Stat } from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import {
  isGift,
  loadFinanceTransactions,
  REVENUE_CATEGORIES,
  revenueCategory,
  sumRevenue,
  transactionLabel,
} from "./revenue";
import { CATEGORY_COLORS, eur, RevenueChart } from "./revenue-chart";

/**
 * Finance (super admin) : chiffres clés, revenus mensuels par catégorie et
 * journal des transactions Stripe (entreprises + centres), groupé par mois.
 */

const PAGE_SIZE = 60;
const PAID_COMPANY_PLANS = ["standard_plus", "premium"];
const PAID_CENTER_PLANS = ["center_plus", "center_premium"];

const SHORT = {
  subscriptions: "Abonnements",
  credits: "Crédits & Last Minute",
  sponsorships: "Sponsoring",
  centers: "Centres",
};
const FILTERS = [
  { key: "all", label: "Toutes" },
  ...Object.keys(REVENUE_CATEGORIES).map((key) => ({ key, label: SHORT[key] })),
];

function monthBounds(offset = 0) {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + offset, 1);
}

const pct = (curr, prev) => (prev ? Math.round(((curr - prev) / prev) * 100) : null);

function Avatar({ url, name }) {
  const [failed, setFailed] = useState(null);
  const letters = (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  if (url && failed !== url) {
    return (
      // biome-ignore lint/performance/noImgElement: logo Supabase Storage
      <img
        src={url}
        alt=""
        onError={() => setFailed(url)}
        className="size-9 shrink-0 rounded-[22%] border border-border/60 bg-white object-cover"
      />
    );
  }
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[22%] bg-primary/10 font-semibold text-primary text-xs">
      {letters}
    </span>
  );
}

function TransactionRow({ t }) {
  const category = revenueCategory(t);
  const amount = Number(t.amount) || 0;
  const time = new Date(t.created_at).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Avatar url={t._company?.avatar} name={t._company?.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-[0.9375rem]">{t._company?.name ?? "Client inconnu"}</span>
        <span className="flex items-center gap-1.5 truncate text-muted-foreground text-sm">
          {category && (
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: CATEGORY_COLORS[category] }}
              aria-hidden="true"
            />
          )}
          <span className="truncate">
            {transactionLabel(t)} · {t._source === "center" ? "Centre" : "Entreprise"} · {time}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        {category ? (
          <span className={cn("font-semibold tabular-nums", amount < 0 && "text-red-600 dark:text-red-400")}>
            {t.currency && t.currency !== "EUR" ? `${amount.toFixed(2)} ${t.currency}` : eur(amount, 2)}
          </span>
        ) : (
          <span className="text-muted-foreground text-sm">{isGift(t) ? "0 €" : "—"}</span>
        )}
        {t.credits_added < 0 && (
          <span className="text-muted-foreground text-xs tabular-nums">
            {t.credits_added} crédit{t.credits_added < -1 ? "s" : ""}
          </span>
        )}
        {t.credits_added > 0 && (
          <span className="text-primary text-xs tabular-nums">
            +{t.credits_added} crédit{t.credits_added > 1 ? "s" : ""}
          </span>
        )}
      </span>
    </li>
  );
}

export function FinanceAdmin() {
  const [transactions, setTransactions] = useState(null);
  const [plans, setPlans] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    loadFinanceTransactions().then(setTransactions);
    Promise.all([
      supabase
        .from("companies")
        .select("id", { count: "exact", head: true })
        .in("subscription_status", PAID_COMPANY_PLANS),
      supabase
        .from("training_centers")
        .select("id", { count: "exact", head: true })
        .in("subscription_status", PAID_CENTER_PLANS),
    ]).then(([c, tc]) => setPlans({ companies: c.count ?? 0, centers: tc.count ?? 0 }));
  }, []);

  const stats = useMemo(() => {
    if (!transactions) return null;
    const now = new Date();
    const thisMonth = monthBounds(0);
    const lastMonth = monthBounds(-1);
    // Même avancement dans le mois précédent (du 1er au même jour)
    const lastMonthSameDay = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), now.getDate(), now.getHours());
    const yearAgo = monthBounds(-11);
    const inRange = (from, to) =>
      transactions.filter((t) => new Date(t.created_at) >= from && new Date(t.created_at) < to);

    const current = inRange(thisMonth, new Date(8.64e15));
    const previous = inRange(lastMonth, lastMonthSameDay < thisMonth ? lastMonthSameDay : thisMonth);
    const year = inRange(yearAgo, new Date(8.64e15));
    // Paiements encaissés (les remboursements, négatifs, réduisent le total mais ne comptent pas comme paiements)
    const paidNow = current.filter((t) => revenueCategory(t) && Number(t.amount) > 0);
    const yearTotal = sumRevenue(year);

    return {
      monthName: thisMonth.toLocaleDateString("fr-FR", { month: "long" }),
      lastMonthName: lastMonth.toLocaleDateString("fr-FR", { month: "long" }),
      month: sumRevenue(current),
      delta: pct(sumRevenue(current), sumRevenue(previous)),
      year: yearTotal,
      yearSubs: yearTotal
        ? Math.round(((sumRevenue(year, "subscriptions") + sumRevenue(year, "centers")) / yearTotal) * 100)
        : 0,
      payments: paidNow.length,
      basket: paidNow.length ? sumRevenue(paidNow) / paidNow.length : 0,
      refunds: current.filter((t) => revenueCategory(t) && Number(t.amount) < 0).length,
    };
  }, [transactions]);

  if (!transactions) return <PageSkeleton />;

  const matches = (t) => filter === "all" || revenueCategory(t) === filter;
  const counts = Object.fromEntries(
    FILTERS.map((f) => [
      f.key,
      f.key === "all" ? null : transactions.filter((t) => revenueCategory(t) === f.key).length,
    ]),
  );
  const query = search.trim().toLowerCase();
  const visible = transactions
    .filter(matches)
    .filter(
      (t) =>
        !query || [t._company?.name, transactionLabel(t), t.description].some((v) => v?.toLowerCase().includes(query)),
    );

  // Groupes par mois (déjà triés du plus récent au plus ancien)
  const groups = [];
  for (const t of visible.slice(0, limit)) {
    const key = t.created_at.slice(0, 7);
    if (groups.at(-1)?.key !== key) groups.push({ key, rows: [] });
    groups.at(-1).rows.push(t);
  }
  const monthTotal = (key) => sumRevenue(visible.filter((t) => t.created_at.startsWith(key)));

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Finance"
        description="Paiements encaissés via Stripe : abonnements, crédits Last Minute, sponsoring et centres de formation."
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Chiffres clés">
        <Stat
          label={`Revenus de ${stats.monthName}`}
          value={eur(stats.month)}
          detail={
            stats.delta == null
              ? `Rien à la même date en ${stats.lastMonthName}`
              : `${stats.delta >= 0 ? "+" : ""}${stats.delta} % vs ${stats.lastMonthName} à la même date`
          }
        />
        <Stat label="12 derniers mois" value={eur(stats.year)} detail={`${stats.yearSubs} % issus des abonnements`} />
        <Stat
          label="Abonnements payants"
          value={plans ? (plans.companies + plans.centers).toLocaleString("fr-FR") : "…"}
          detail={
            plans &&
            `${plans.companies} entreprise${plans.companies > 1 ? "s" : ""} · ${plans.centers} centre${plans.centers > 1 ? "s" : ""}`
          }
        />
        <Stat
          label={`Paiements en ${stats.monthName}`}
          value={stats.payments.toLocaleString("fr-FR")}
          detail={[
            stats.payments ? `Panier moyen ${eur(stats.basket, 2)}` : "Aucun paiement ce mois-ci",
            stats.refunds ? `${stats.refunds} remboursement${stats.refunds > 1 ? "s" : ""}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      </section>

      <RevenueChart transactions={transactions} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <h2 className="font-semibold text-[1.0625rem] tracking-[-0.01em] lg:mr-2">Transactions</h2>
          <Segmented
            label="Catégorie"
            value={filter}
            onChange={(k) => {
              setFilter(k);
              setLimit(PAGE_SIZE);
            }}
            options={FILTERS.map((f) => ({ ...f, count: counts[f.key] }))}
          />
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setLimit(PAGE_SIZE);
            }}
            placeholder="Client ou type de paiement"
            className="lg:ml-auto lg:w-72"
          />
        </div>

        {visible.length === 0 ? (
          <p className="rounded-2xl border border-border/60 bg-card py-12 text-center text-muted-foreground text-sm">
            {query ? "Aucune transaction pour cette recherche." : "Aucune transaction."}
          </p>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((g) => (
              <section key={g.key} className="flex flex-col gap-2" aria-label={g.key}>
                <h3 className="flex items-baseline justify-between px-1 text-sm">
                  <span className="font-medium text-muted-foreground capitalize">
                    {new Date(`${g.key}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </span>
                  <span className="font-medium tabular-nums">{eur(monthTotal(g.key), 2)}</span>
                </h3>
                <ul
                  className={cn(
                    "divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs",
                  )}
                >
                  {g.rows.map((t) => (
                    <TransactionRow key={`${t._source}-${t.id}`} t={t} />
                  ))}
                </ul>
              </section>
            ))}
            {visible.length > limit && (
              <Button
                variant="ghost"
                className="self-center rounded-full text-muted-foreground"
                onClick={() => setLimit((l) => l + PAGE_SIZE)}
              >
                Afficher {Math.min(PAGE_SIZE, visible.length - limit)} de plus ({visible.length - limit} restantes)
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
