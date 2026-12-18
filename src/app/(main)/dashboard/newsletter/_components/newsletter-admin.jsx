"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Check, Copy, Download, Mail, RefreshCw, Trash2 } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import {
  PageHeader,
  PageSkeleton,
  Pill,
  SearchField,
  Segmented,
  Stat,
  Surface,
} from "@/app/(main)/dashboard/_components/space-ui";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { NEWSLETTER_ROLE_BY_KEY, NEWSLETTER_ROLES } from "@/lib/newsletter";
import { postWithAuth } from "@/lib/supabase/auth-fetch";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/**
 * Newsletter (super admin) : abonnés inscrits depuis le site (section
 * newsletter du pied de page), évolution mensuelle, export et suppression
 * (une adresse, ou plusieurs en mode sélection ; annulable depuis le toast).
 * La suppression passe par /api/admin/newsletter (la RLS n'ouvre que la lecture).
 */

const PAGE_SIZE = 100;

const ROLES = NEWSLETTER_ROLE_BY_KEY;

const chartConfig = Object.fromEntries(NEWSLETTER_ROLES.map((r) => [r.key, { label: r.plural, color: r.color }]));

const plural = (n, word) => `${n.toLocaleString("fr-FR")} ${word}${n > 1 ? "s" : ""}`;
const frDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

// ─── Export ──────────────────────────────────────────────────────────────────

const csvCell = (v) => (/[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function toCsv(rows) {
  const lines = rows.map((s) =>
    [s.email, ROLES[s.role]?.label ?? s.role ?? "", new Date(s.created_at).toLocaleDateString("fr-FR")]
      .map((v) => csvCell(String(v)))
      .join(","),
  );
  return ["email,profil,inscrit_le", ...lines].join("\n");
}

function toJson(rows) {
  return JSON.stringify(
    rows.map((s) => ({ email: s.email, profil: s.role, inscrit_le: s.created_at.slice(0, 10) })),
    null,
    2,
  );
}

const FORMATS = {
  emails: {
    label: "Adresses",
    hint: "Une adresse par ligne, à coller dans un outil d'envoi.",
    build: (r) => r.map((s) => s.email).join("\n"),
  },
  csv: {
    label: "CSV",
    hint: "Pour Excel, Numbers ou un outil d'e-mailing.",
    build: toCsv,
    mime: "text/csv;charset=utf-8",
    ext: "csv",
  },
  json: { label: "JSON", hint: "Pour un import technique.", build: toJson, mime: "application/json", ext: "json" },
};

function ExportDialog({ open, onOpenChange, rows, scopeLabel }) {
  const [format, setFormat] = useState("csv");
  const [copied, setCopied] = useState(false);
  const content = useMemo(() => (open ? FORMATS[format].build(rows) : ""), [open, format, rows]);

  async function copy() {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function download() {
    const f = FORMATS[format];
    // BOM : Excel lit alors correctement les accents du CSV
    const blob = new Blob([f.ext === "csv" ? "﻿" : "", content], { type: f.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `newsletter-${new Date().toISOString().slice(0, 10)}.${f.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(90dvh,44rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl"
      >
        <header className="flex flex-col gap-1 px-6 pt-6 pb-4">
          <DialogTitle className="font-semibold text-[1.0625rem] tracking-[-0.01em]">Exporter les abonnés</DialogTitle>
          <DialogDescription>
            {plural(rows.length, "adresse")} · {scopeLabel}
          </DialogDescription>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-6">
          <Segmented
            label="Format"
            value={format}
            onChange={(f) => {
              setFormat(f);
              setCopied(false);
            }}
            options={Object.entries(FORMATS).map(([key, f]) => ({ key, label: f.label }))}
          />
          <p className="px-1 text-muted-foreground text-xs">{FORMATS[format].hint}</p>
          <pre className="min-h-32 flex-1 overflow-auto rounded-xl bg-muted/60 p-4 font-mono text-xs leading-relaxed">
            {content || "Aucune adresse."}
          </pre>
        </div>
        <footer className="mt-4 flex items-center justify-end gap-2 border-border/60 border-t bg-muted/30 px-6 py-3.5">
          <DialogClose className="h-9 rounded-full px-4 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60">
            Fermer
          </DialogClose>
          <Button variant="outline" className="h-9 rounded-full" onClick={copy} disabled={!rows.length}>
            {copied ? <Check className="mr-1.5 size-4 text-emerald-500" /> : <Copy className="mr-1.5 size-4" />}
            {copied ? "Copié" : "Copier"}
          </Button>
          {FORMATS[format].ext && (
            <Button className="h-9 rounded-full" onClick={download} disabled={!rows.length}>
              <Download className="mr-1.5 size-4" />
              Télécharger
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

// ─── Graphique ───────────────────────────────────────────────────────────────

function SignupChart({ subscribers }) {
  const series = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      return {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleDateString("fr-FR", { month: "short" }),
        full: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
        ...Object.fromEntries(NEWSLETTER_ROLES.map((r) => [r.key, 0])),
      };
    });
    const byKey = Object.fromEntries(months.map((m) => [m.key, m]));
    for (const s of subscribers) {
      const m = byKey[s.created_at?.slice(0, 7)];
      const role = ROLES[s.role] ? s.role : "other";
      if (m) m[role] += 1;
    }
    return months;
  }, [subscribers]);
  const total = series.reduce((n, m) => n + NEWSLETTER_ROLES.reduce((k, r) => k + m[r.key], 0), 0);
  // Seuls les profils présents sur la période apparaissent dans le graphique et la légende
  const shown = NEWSLETTER_ROLES.filter((r) => series.some((m) => m[r.key] > 0));

  return (
    <Surface
      title="Inscriptions"
      description={`${total.toLocaleString("fr-FR")} ${total > 1 ? "nouveaux abonnés" : "nouvel abonné"} sur 12 mois`}
    >
      <ChartContainer config={chartConfig} className="aspect-auto h-52 w-full">
        <BarChart data={series} margin={{ left: 0, right: 4, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={<ChartTooltipContent labelFormatter={(_, p) => p?.[0]?.payload?.full} />}
          />
          <ChartLegend content={<ChartLegendContent />} />
          {shown.map((r) => (
            <Bar key={r.key} dataKey={r.key} stackId="a" fill={`var(--color-${r.key})`} />
          ))}
        </BarChart>
      </ChartContainer>
    </Surface>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function NewsletterAdmin() {
  const [subscribers, setSubscribers] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [exportOpen, setExportOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  // Désinscrire : droit « Supprimer » de la newsletter (super admin : toujours)
  const canDelete = can(useAdminAccess(), "newsletter", "delete");
  const [selected, setSelected] = useState(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data, error } = await supabase
      .from("newsletter_subscribers")
      .select("id, email, role, created_at")
      .order("created_at", { ascending: false });
    setRefreshing(false);
    if (error) {
      toast.error("Les abonnés n'ont pas pu être chargés.", { description: error.message });
      setSubscribers((prev) => prev ?? []);
      return;
    }
    setSubscribers(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Échap : quitte le mode sélection
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e) => e.key === "Escape" && !confirmOpen && stopSelecting();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function restore(rows) {
    try {
      const res = await postWithAuth("/api/admin/newsletter", { action: "restore", rows });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Restauration impossible.");
      const restored = json.restored ?? [];
      setSubscribers((list) => [...restored, ...list].sort((a, b) => b.created_at.localeCompare(a.created_at)));
      const skipped = rows.length - restored.length;
      if (skipped > 0) {
        toast.info(
          skipped === 1
            ? "Une adresse s'est réinscrite entre-temps."
            : `${skipped} adresses se sont réinscrites entre-temps.`,
        );
      }
    } catch (e) {
      toast.error("Les abonnés n'ont pas pu être restaurés.", { description: e.message });
    }
  }

  /** Suppression optimiste : la ligne disparaît tout de suite, revient si le serveur refuse. */
  async function remove(ids) {
    const removed = subscribers.filter((s) => ids.includes(s.id));
    setSubscribers((list) => list.filter((s) => !ids.includes(s.id)));
    setSelected(new Set());
    try {
      const res = await postWithAuth("/api/admin/newsletter", { action: "delete", ids });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Suppression impossible.");
      const deleted = json.deleted ?? [];
      if (selecting) setSelecting(false);
      toast(deleted.length === 1 ? `${deleted[0].email} supprimé` : `${deleted.length} abonnés supprimés`, {
        action: { label: "Annuler", onClick: () => restore(deleted) },
      });
    } catch (e) {
      setSubscribers((list) => [...removed, ...list].sort((a, b) => b.created_at.localeCompare(a.created_at)));
      toast.error("La suppression a échoué.", { description: e.message });
    }
  }

  const stats = useMemo(() => {
    const list = subscribers ?? [];
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const count = (from, to) =>
      list.filter((s) => new Date(s.created_at) >= from && new Date(s.created_at) < to).length;
    return {
      total: list.length,
      byRole: Object.fromEntries(
        NEWSLETTER_ROLES.map((r) => [r.key, list.filter((s) => (ROLES[s.role] ? s.role : "other") === r.key).length]),
      ),
      candidates: list.filter((s) => ROLES[s.role]?.group === "candidates").length,
      pros: list.filter((s) => ROLES[s.role]?.group === "pros").length,
      month: count(thisMonth, new Date(8.64e15)),
      previous: count(lastMonth, thisMonth),
      monthName: thisMonth.toLocaleDateString("fr-FR", { month: "long" }),
      lastMonthName: lastMonth.toLocaleDateString("fr-FR", { month: "long" }),
    };
  }, [subscribers]);

  if (!subscribers) return <PageSkeleton />;

  const query = search.trim().toLowerCase();
  const visible = subscribers.filter(
    (s) =>
      (filter === "all" || (ROLES[s.role] ? s.role : "other") === filter) &&
      (!query || s.email?.toLowerCase().includes(query)),
  );
  const scopeLabel = [
    filter === "all" ? "tous les profils" : ROLES[filter].plural.toLowerCase(),
    query && `recherche « ${search.trim()} »`,
  ]
    .filter(Boolean)
    .join(" · ");

  // Groupes par mois (liste déjà triée du plus récent au plus ancien)
  const groups = [];
  for (const s of visible.slice(0, limit)) {
    const key = s.created_at.slice(0, 7);
    if (groups.at(-1)?.key !== key) groups.push({ key, rows: [] });
    groups.at(-1).rows.push(s);
  }
  const monthCount = Object.fromEntries(
    groups.map((g) => [g.key, visible.filter((s) => s.created_at.startsWith(g.key)).length]),
  );
  const share = (n) => (stats.total ? `${Math.round((n / stats.total) * 100)} % des abonnés` : "—");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Newsletter"
        description="Adresses inscrites depuis le formulaire newsletter du site."
        actions={
          <>
            <Button variant="ghost" size="sm" className="rounded-full" onClick={load} disabled={refreshing}>
              <RefreshCw className={cn("mr-1.5 size-3.5", refreshing && "animate-spin")} aria-hidden="true" />
              Actualiser
            </Button>
            <Button size="sm" className="h-9 rounded-full px-4" onClick={() => setExportOpen(true)}>
              <Download className="mr-1.5 size-4" aria-hidden="true" />
              Exporter
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Chiffres clés">
        <Stat label="Abonnés" value={stats.total.toLocaleString("fr-FR")} detail="Toutes les inscriptions" />
        <Stat
          label="Candidats"
          value={stats.candidates.toLocaleString("fr-FR")}
          detail={`${share(stats.candidates)} · débutants inclus`}
        />
        <Stat
          label="Professionnels"
          value={stats.pros.toLocaleString("fr-FR")}
          detail="Entreprises, centres et formateurs"
        />
        <Stat
          label={`Nouveaux en ${stats.monthName}`}
          value={stats.month.toLocaleString("fr-FR")}
          detail={`${stats.previous.toLocaleString("fr-FR")} en ${stats.lastMonthName}`}
        />
      </section>

      <SignupChart subscribers={subscribers} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <h2 className="font-semibold text-[1.0625rem] tracking-[-0.01em] sm:mr-2">Abonnés</h2>
          <Segmented
            label="Profil"
            value={filter}
            onChange={(k) => {
              setFilter(k);
              setLimit(PAGE_SIZE);
            }}
            options={[
              { key: "all", label: "Tous" },
              // Profils sans abonné masqués, sauf celui actuellement filtré
              ...NEWSLETTER_ROLES.filter((r) => stats.byRole[r.key] > 0 || r.key === filter).map((r) => ({
                key: r.key,
                label: r.plural,
                count: stats.byRole[r.key],
              })),
            ]}
          />
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setLimit(PAGE_SIZE);
            }}
            placeholder="Rechercher une adresse"
            className="sm:ml-auto sm:w-72"
          />
          {subscribers.length > 0 && canDelete && (
            <Button
              variant={selecting ? "secondary" : "ghost"}
              size="sm"
              className="h-9 shrink-0 rounded-full px-4"
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            >
              {selecting ? "Terminé" : "Sélectionner"}
            </Button>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border/60 border-dashed px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Mail className="size-5 text-muted-foreground" aria-hidden="true" />
            </span>
            <p className="text-muted-foreground text-sm">
              {subscribers.length === 0
                ? "Personne ne s'est encore inscrit à la newsletter."
                : "Aucune adresse ne correspond."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((g) => (
              <section key={g.key} className="flex flex-col gap-2" aria-label={g.key}>
                <h3 className="flex items-baseline justify-between px-1 text-sm">
                  <span className="font-medium text-muted-foreground first-letter:uppercase">
                    {new Date(`${g.key}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </span>
                  <span className="text-muted-foreground tabular-nums">{plural(monthCount[g.key], "inscription")}</span>
                </h3>
                <ul className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs [&>li+li]:border-border/60 [&>li+li]:border-t">
                  {g.rows.map((s) => {
                    const checked = selected.has(s.id);
                    return (
                      // biome-ignore lint/a11y/useKeyWithClickEvents: raccourci souris ; au clavier, la case ronde de la ligne
                      <li
                        key={s.id}
                        className={cn(
                          "group/row flex items-center gap-3 px-4 py-3 transition-colors duration-150",
                          selecting && "cursor-pointer hover:bg-muted/40 active:bg-muted/70 active:duration-0",
                          checked && "bg-primary/[0.04]",
                        )}
                        onClick={selecting ? () => toggle(s.id) : undefined}
                      >
                        {selecting ? (
                          // biome-ignore lint/a11y/useSemanticElements: case ronde, état exposé par aria-checked
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label={`Sélectionner ${s.email}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(s.id);
                            }}
                            className="flex size-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                          >
                            <span
                              className={cn(
                                "flex size-[22px] items-center justify-center rounded-full border-[1.5px] transition-[background-color,border-color,transform] duration-150 active:scale-90",
                                checked
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-muted-foreground/40",
                              )}
                            >
                              {checked && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                            </span>
                          </button>
                        ) : (
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground text-sm uppercase">
                            {s.email?.[0] ?? "?"}
                          </span>
                        )}
                        {selecting ? (
                          <span className="min-w-0 flex-1 truncate font-medium text-[0.9375rem]">{s.email}</span>
                        ) : (
                          <a
                            href={`mailto:${s.email}`}
                            className="min-w-0 flex-1 truncate font-medium text-[0.9375rem] outline-none hover:text-primary focus-visible:text-primary"
                          >
                            {s.email}
                          </a>
                        )}
                        {ROLES[s.role] ? (
                          <Pill className={ROLES[s.role].className}>{ROLES[s.role].label}</Pill>
                        ) : (
                          s.role && <Pill className="bg-muted text-muted-foreground">{s.role}</Pill>
                        )}
                        <span className="hidden w-24 shrink-0 text-right text-muted-foreground text-sm tabular-nums sm:block">
                          {frDate(s.created_at)}
                        </span>
                        {!selecting && canDelete && (
                          <button
                            type="button"
                            onClick={() => remove([s.id])}
                            aria-label={`Supprimer ${s.email}`}
                            title="Supprimer"
                            className="-mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-[opacity,background-color,color] duration-100 hover:bg-red-500/10 hover:text-red-600 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:bg-red-500/15 group-hover/row:opacity-100 dark:hover:text-red-400 [@media(hover:hover)]:opacity-0"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    );
                  })}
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

      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} rows={visible} scopeLabel={scopeLabel} />

      <SelectionBar
        open={selecting}
        count={selected.size}
        allSelected={visible.length > 0 && visible.every((s) => selected.has(s.id))}
        onSelectAll={() =>
          setSelected((prev) => (visible.every((s) => prev.has(s.id)) ? new Set() : new Set(visible.map((s) => s.id))))
        }
        visibleCount={visible.length}
        onDelete={() => setConfirmOpen(true)}
        onDone={stopSelecting}
      />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {selected.size === 1 ? "Supprimer cet abonné ?" : `Supprimer ${selected.size} abonnés ?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selected.size === 1 ? "L'adresse ne recevra plus" : "Ces adresses ne recevront plus"} la newsletter et
              disparaîtront des exports. Vous pourrez annuler juste après depuis la notification.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmOpen(false);
                remove([...selected]);
              }}
            >
              Supprimer
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── Sélection ───────────────────────────────────────────────────────────────

/** Barre flottante du mode sélection : apparaît depuis le bas, repart par le bas. */
function SelectionBar({ open, count, allSelected, onSelectAll, visibleCount, onDelete, onDone }) {
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: "spring", bounce: 0, visualDuration: 0.3 }}
            className="-translate-x-1/2 fixed bottom-5 left-1/2 z-40 md:left-[calc(50%+var(--sidebar-width,0px)/2)]"
            role="toolbar"
            aria-label="Abonnés sélectionnés"
          >
            <div className="flex items-center gap-1 rounded-full border border-border/60 bg-popover/90 p-1.5 pl-4 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.3)] backdrop-blur-xl backdrop-saturate-150 [@media(prefers-reduced-transparency:reduce)]:bg-popover">
              <span className="mr-2 whitespace-nowrap font-medium text-sm tabular-nums" aria-live="polite">
                {count === 0 ? "Aucun sélectionné" : count === 1 ? "1 sélectionné" : `${count} sélectionnés`}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={onSelectAll}
                disabled={visibleCount === 0}
              >
                {allSelected ? "Tout désélectionner" : `Tout (${visibleCount})`}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="rounded-full"
                onClick={onDelete}
                disabled={count === 0}
              >
                <Trash2 className="mr-1.5 size-3.5" aria-hidden="true" />
                Supprimer
              </Button>
              <Button variant="ghost" size="sm" className="rounded-full" onClick={onDone}>
                Terminé
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
