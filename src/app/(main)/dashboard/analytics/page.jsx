"use client";

import { useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

import { ChartColumn } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";

import {
  EmptyState,
  ListGroup,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  Segmented,
  Stat,
  Surface,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ChartContainer } from "@/components/ui/chart";
import { CATEGORY } from "@/constants/categories";
import { supabase } from "@/lib/supabase/supabaseClient";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getCatAcronym(id) {
  return CATEGORY.find((c) => c.id === id)?.acronym ?? id ?? "—";
}

function getInitials(firstname, lastname) {
  return `${(firstname ?? "").charAt(0)}${(lastname ?? "").charAt(0)}`.toUpperCase();
}

function formatDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms <= 0) return "—";
  const minutes = ms / 60000;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} h`;
  const days = hours / 24;
  return `${Math.round(days)} j`;
}

const PERIOD_OPTIONS = [
  { value: "1w", label: "1 sem." },
  { value: "1m", label: "1 mois" },
  { value: "6m", label: "6 mois" },
  { value: "1y", label: "1 an" },
];

const PERIOD_DAYS = { "1w": 7, "1m": 30, "6m": 180, "1y": 365 };

function getDayLabel(date) {
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function getWeekStartKey(date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d.toISOString().slice(0, 10);
}

function getWeekLabel(date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function getMonthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthLabel(date) {
  return date.toLocaleDateString("fr-FR", {
    month: "short",
    year: "2-digit",
  });
}

function buildTimeSeries(period, jobs, apps) {
  const days = PERIOD_DAYS[period];
  const granularity = period === "1w" || period === "1m" ? "day" : period === "6m" ? "week" : "month";
  const now = new Date();
  const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const buckets = new Map();

  if (granularity === "day") {
    for (let i = 0; i < days; i++) {
      const d = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, {
        label: getDayLabel(d),
        missions: 0,
        candidatures: 0,
      });
    }
  } else if (granularity === "week") {
    let d = new Date(startDate);
    const dayOfWeek = d.getDay();
    d.setDate(d.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    while (d <= now) {
      const key = d.toISOString().slice(0, 10);
      if (!buckets.has(key)) {
        buckets.set(key, {
          label: getWeekLabel(d),
          missions: 0,
          candidatures: 0,
        });
      }
      d = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000);
    }
  } else {
    let d = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    while (d <= now) {
      const key = getMonthKey(d);
      if (!buckets.has(key)) {
        buckets.set(key, {
          label: getMonthLabel(d),
          missions: 0,
          candidatures: 0,
        });
      }
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
  }

  for (const j of jobs) {
    const date = new Date(j.created_at);
    if (date < startDate) continue;
    const key =
      granularity === "day"
        ? date.toISOString().slice(0, 10)
        : granularity === "week"
          ? getWeekStartKey(date)
          : getMonthKey(date);
    const bucket = buckets.get(key);
    if (bucket) bucket.missions++;
  }

  for (const a of apps) {
    const date = new Date(a.created_at);
    if (date < startDate) continue;
    const key =
      granularity === "day"
        ? date.toISOString().slice(0, 10)
        : granularity === "week"
          ? getWeekStartKey(date)
          : getMonthKey(date);
    const bucket = buckets.get(key);
    if (bucket) bucket.candidatures++;
  }

  return Array.from(buckets.values());
}

function buildCategoryData(period, jobs, apps) {
  const days = PERIOD_DAYS[period];
  const now = new Date();
  const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const filteredJobs = jobs.filter((j) => new Date(j.created_at) >= startDate);
  const filteredApps = apps.filter((a) => new Date(a.created_at) >= startDate);

  const catMap = new Map();
  for (const j of filteredJobs) {
    if (!j.category) continue;
    if (!catMap.has(j.category)) {
      catMap.set(j.category, {
        name: getCatAcronym(j.category),
        missions: 0,
        candidatures: 0,
      });
    }
    catMap.get(j.category).missions++;
  }
  for (const a of filteredApps) {
    const catId = a.jobs?.category;
    if (!catId || !catMap.has(catId)) continue;
    catMap.get(catId).candidatures++;
  }

  return Array.from(catMap.values()).sort((a, b) => b.missions - a.missions);
}

// ─── Custom Tooltip ───────────────────────────────────────────────────────────

function ChartTip({ active, payload, label, totalMissions }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-background p-2.5 shadow-md text-xs">
      <p className="font-semibold mb-1.5">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-1.5">
          <span className="size-2 rounded-full shrink-0" style={{ background: p.color }} />
          <span className="text-muted-foreground">
            {p.name} : <span className="text-foreground font-medium">{p.value}</span>
            {totalMissions != null && p.dataKey === "missions" && totalMissions > 0 && (
              <span className="text-muted-foreground">
                {" "}
                ({Math.round((p.value / totalMissions) * 100)}
                %)
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Chart configs ────────────────────────────────────────────────────────────

const lineConfig = {
  missions: { label: "Missions créées", color: "var(--chart-1)" },
  candidatures: {
    label: "Candidatures reçues",
    color: "var(--chart-2)",
  },
};

const barConfig = {
  missions: { label: "Missions", color: "var(--chart-1)" },
  candidatures: { label: "Candidatures", color: "var(--chart-2)" },
};

// ─── Chart components ─────────────────────────────────────────────────────────

function MissionsLineChart({ data }) {
  return (
    <ChartContainer config={lineConfig} className="min-h-50 w-full">
      <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
        <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip
          content={({ active, payload, label }) => <ChartTip active={active} payload={payload} label={label} />}
        />
        <Line
          type="monotone"
          dataKey="missions"
          name="Missions créées"
          stroke="var(--chart-1)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
        <Line
          type="monotone"
          dataKey="candidatures"
          name="Candidatures reçues"
          stroke="var(--chart-2)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
      </LineChart>
    </ChartContainer>
  );
}

function CategoryBarChart({ data }) {
  const totalMissions = data.reduce((s, d) => s + d.missions, 0);
  return (
    <ChartContainer config={barConfig} className="min-h-55 w-full">
      <ComposedChart data={data} margin={{ top: 5, right: 20, left: -20, bottom: 35 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          angle={-35}
          textAnchor="end"
          interval={0}
        />
        <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={{ fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
        />
        <Tooltip
          content={({ active, payload, label }) => (
            <ChartTip active={active} payload={payload} label={label} totalMissions={totalMissions} />
          )}
        />
        <Bar yAxisId="left" dataKey="missions" name="Missions" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="candidatures"
          name="Candidatures"
          stroke="var(--chart-2)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
      </ComposedChart>
    </ChartContainer>
  );
}

// ─── Legend dot ───────────────────────────────────────────────────────────────

function ChartLegend() {
  return (
    <div className="flex shrink-0 items-center gap-3 text-muted-foreground text-xs">
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-chart-1" aria-hidden="true" />
        Missions
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-chart-2" aria-hidden="true" />
        Candidatures
      </span>
    </div>
  );
}

// ─── Graphique dans une surface ───────────────────────────────────────────────

function ChartSurface({ title, description, empty, children }) {
  return (
    <Surface title={title} description={description} action={!empty && <ChartLegend />}>
      {empty ? <p className="py-12 text-center text-muted-foreground text-sm">{empty}</p> : children}
    </Surface>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [period, setPeriod] = useState("6m");

  // biome-ignore lint/correctness/useExhaustiveDependencies: router is stable
  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        // Session absente ou expirée : reconnexion, puis retour sur la page
        router.replace(`/auth/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }

      const { data: company } = await supabase.from("companies").select("id").eq("id", user.id).maybeSingle();

      if (!company) {
        setLoading(false);
        return;
      }

      const companyId = company.id;

      const [jobsResult, appsResult] = await Promise.all([
        supabase.from("jobs").select("*").eq("company_id", companyId).order("created_at", { ascending: true }),
        supabase
          .from("applications")
          .select(
            "id, created_at, updated_at, current_status, jobs(id, isLastMinute, category), profiles(id, firstname, lastname, avatar_url)",
          )
          .eq("company_id", companyId)
          .order("created_at", { ascending: true }),
      ]);

      setJobs(jobsResult.data ?? []);
      setApplications(appsResult.data ?? []);
      setLoading(false);
    }
    init();
  }, []);

  const now = useMemo(() => new Date(), []);
  const todayStr = now.toISOString().split("T")[0];
  const sevenDaysAgo = useMemo(() => new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), [now]);

  // ── Segmentation ──────────────────────────────────────────────────────────

  const classicJobs = useMemo(() => jobs.filter((j) => !j.isLastMinute && j.status !== "archived"), [jobs]);
  const classicActiveJobs = useMemo(() => classicJobs.filter((j) => j.status === "published"), [classicJobs]);
  const lmJobs = useMemo(() => jobs.filter((j) => j.isLastMinute), [jobs]);
  const lmActiveJobs = useMemo(
    () => lmJobs.filter((j) => new Date(j.created_at) >= sevenDaysAgo && (!j.start_date || j.start_date >= todayStr)),
    [lmJobs, sevenDaysAgo, todayStr],
  );

  const classicApps = useMemo(() => applications.filter((a) => !a.jobs?.isLastMinute), [applications]);
  const lmApps = useMemo(() => applications.filter((a) => !!a.jobs?.isLastMinute), [applications]);

  // ── Classic KPIs ──────────────────────────────────────────────────────────

  const classicSignedApps = useMemo(
    () => classicApps.filter((a) => a.current_status === "contract_signed_pro"),
    [classicApps],
  );

  const classicJobsWithContract = useMemo(() => {
    const jobIds = new Set(classicSignedApps.map((a) => a.jobs?.id).filter(Boolean));
    return classicActiveJobs.filter((j) => jobIds.has(j.id)).length;
  }, [classicActiveJobs, classicSignedApps]);

  const classicTauxPourvoi =
    classicActiveJobs.length > 0 ? Math.round((classicJobsWithContract / classicActiveJobs.length) * 100) : 0;

  const classicAgentsRecrutés = useMemo(
    () => new Set(classicSignedApps.map((a) => a.profiles?.id).filter(Boolean)).size,
    [classicSignedApps],
  );

  const classicAvgTime = useMemo(() => {
    if (!classicSignedApps.length) return null;
    const total = classicSignedApps.reduce((sum, a) => {
      const start = new Date(a.created_at).getTime();
      const end = new Date(a.updated_at ?? a.created_at).getTime();
      return sum + Math.max(0, end - start);
    }, 0);
    return total / classicSignedApps.length;
  }, [classicSignedApps]);

  const classicMoyApps =
    classicActiveJobs.length > 0 ? (classicApps.length / classicActiveJobs.length).toFixed(1).replace(".", ",") : "—";

  // ── LM KPIs ───────────────────────────────────────────────────────────────

  const lmSignedApps = useMemo(() => lmApps.filter((a) => a.current_status === "contract_signed_pro"), [lmApps]);

  const lmJobsWithContract = useMemo(() => {
    const jobIds = new Set(lmSignedApps.map((a) => a.jobs?.id).filter(Boolean));
    return lmActiveJobs.filter((j) => jobIds.has(j.id)).length;
  }, [lmActiveJobs, lmSignedApps]);

  const lmTauxPourvoi = lmActiveJobs.length > 0 ? Math.round((lmJobsWithContract / lmActiveJobs.length) * 100) : 0;

  const lmAgentsRecrutés = useMemo(
    () => new Set(lmSignedApps.map((a) => a.profiles?.id).filter(Boolean)).size,
    [lmSignedApps],
  );

  const lmAvgTime = useMemo(() => {
    if (!lmSignedApps.length) return null;
    const total = lmSignedApps.reduce((sum, a) => {
      const start = new Date(a.created_at).getTime();
      const end = new Date(a.updated_at ?? a.created_at).getTime();
      return sum + Math.max(0, end - start);
    }, 0);
    return total / lmSignedApps.length;
  }, [lmSignedApps]);

  const lmMoyApps = lmActiveJobs.length > 0 ? (lmApps.length / lmActiveJobs.length).toFixed(1).replace(".", ",") : "—";

  // ── Chart data ────────────────────────────────────────────────────────────

  const classicLineData = useMemo(
    () => buildTimeSeries(period, classicJobs, classicApps),
    [period, classicJobs, classicApps],
  );
  const classicCategoryData = useMemo(
    () => buildCategoryData(period, classicJobs, classicApps),
    [period, classicJobs, classicApps],
  );
  const lmLineData = useMemo(() => buildTimeSeries(period, lmJobs, lmApps), [period, lmJobs, lmApps]);
  const lmCategoryData = useMemo(() => buildCategoryData(period, lmJobs, lmApps), [period, lmJobs, lmApps]);

  // ── Top agents ────────────────────────────────────────────────────────────

  const topAgents = useMemo(() => {
    const agentMap = new Map();
    for (const app of [...classicSignedApps, ...lmSignedApps]) {
      const profile = app.profiles;
      if (!profile?.id) continue;
      if (!agentMap.has(profile.id)) {
        agentMap.set(profile.id, { profile, count: 0 });
      }
      agentMap.get(profile.id).count++;
    }
    return Array.from(agentMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [classicSignedApps, lmSignedApps]);

  // ── Render ────────────────────────────────────────────────────────────────

  const plural = (n, word) => `${n} ${word}${n !== 1 ? "s" : ""}`;
  const periodSelector = (
    <Segmented
      label="Période des graphiques"
      value={period}
      onChange={setPeriod}
      options={PERIOD_OPTIONS.map((o) => ({ key: o.value, label: o.label }))}
    />
  );

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Statistiques"
        description="La performance de vos recrutements."
        actions={!loading && jobs.length > 0 && periodSelector}
      />

      {loading ? (
        <PageSkeleton />
      ) : jobs.length === 0 && applications.length === 0 ? (
        <EmptyState
          icon={ChartColumn}
          title="Aucune donnée pour l'instant"
          description="Publiez des offres et recevez des candidatures pour voir vos statistiques."
        />
      ) : (
        <>
          <section className="flex flex-col gap-4">
            <SectionTitle>Missions classiques</SectionTitle>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <Stat label="Missions publiées" value={classicActiveJobs.length} />
              <Stat label="Candidatures reçues" value={classicApps.length} />
              <Stat
                label="Taux de pourvoi"
                value={`${classicTauxPourvoi} %`}
                detail={`${plural(classicJobsWithContract, "mission")} pourvue${classicJobsWithContract !== 1 ? "s" : ""}`}
              />
              <Stat
                label="Délai moyen de recrutement"
                value={formatDuration(classicAvgTime)}
                detail="De la candidature au contrat signé"
              />
              <Stat label="Agents recrutés" value={classicAgentsRecrutés} />
              <Stat label="Candidatures par mission" value={classicMoyApps} detail="En moyenne" />
            </div>
            {classicJobs.length > 0 ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartSurface
                  title="Missions et candidatures"
                  description="Créées et reçues sur la période"
                  empty={
                    !classicLineData.some((d) => d.missions > 0 || d.candidatures > 0) &&
                    "Aucune mission créée sur cette période."
                  }
                >
                  <MissionsLineChart data={classicLineData} />
                </ChartSurface>
                <ChartSurface
                  title="Répartition par poste"
                  description="Missions et candidatures par catégorie"
                  empty={classicCategoryData.length === 0 && "Aucune donnée pour cette période."}
                >
                  <CategoryBarChart data={classicCategoryData} />
                </ChartSurface>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">Aucune mission classique publiée.</p>
            )}
          </section>

          {lmJobs.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle>Missions Last Minute</SectionTitle>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label="Missions actives" value={lmActiveJobs.length} detail="Créées il y a moins de 7 jours" />
                <Stat label="Candidatures reçues" value={lmApps.length} />
                <Stat
                  label="Taux de pourvoi"
                  value={`${lmTauxPourvoi} %`}
                  detail={`${plural(lmJobsWithContract, "mission")} pourvue${lmJobsWithContract !== 1 ? "s" : ""}`}
                />
                <Stat
                  label="Délai moyen de pourvoi"
                  value={formatDuration(lmAvgTime)}
                  detail="De la candidature au contrat signé"
                />
                <Stat label="Agents recrutés" value={lmAgentsRecrutés} />
                <Stat label="Candidatures par mission" value={lmMoyApps} detail="En moyenne" />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartSurface title="Missions et candidatures" description="Last Minute, sur la période">
                  <MissionsLineChart data={lmLineData} />
                </ChartSurface>
                <ChartSurface
                  title="Répartition par poste"
                  description="Last Minute, par catégorie"
                  empty={lmCategoryData.length === 0 && "Aucune donnée pour cette période."}
                >
                  <CategoryBarChart data={lmCategoryData} />
                </ChartSurface>
              </div>
            </section>
          )}

          {topAgents.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle>Agents les plus recrutés</SectionTitle>
              <ListGroup className="lg:max-w-xl">
                {topAgents.map(({ profile, count }, i) => (
                  <li key={profile.id} className="flex items-center gap-3.5 px-4 py-3">
                    <span className="w-5 shrink-0 text-center font-semibold text-muted-foreground tabular-nums">
                      {i + 1}
                    </span>
                    <Avatar className="size-9 shrink-0">
                      <AvatarImage src={profile.avatar_url} />
                      <AvatarFallback className="bg-primary/10 font-semibold text-primary text-xs">
                        {getInitials(profile.firstname, profile.lastname)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate font-medium text-[0.9375rem]">
                      {`${profile.firstname ?? ""} ${profile.lastname ?? ""}`.trim() || "—"}
                    </span>
                    <span className="shrink-0 text-muted-foreground text-sm tabular-nums">
                      {plural(count, "contrat")} signé{count > 1 ? "s" : ""}
                    </span>
                  </li>
                ))}
              </ListGroup>
            </section>
          )}
        </>
      )}
    </div>
  );
}
