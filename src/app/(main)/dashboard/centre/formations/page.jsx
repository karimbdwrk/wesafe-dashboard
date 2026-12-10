"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { BookOpen, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  currentUserId,
  fetchCategories,
  formatSessionDates,
  TRAINING_STATUS,
  toneClass,
  trainingVisibility,
  upcomingSessions,
} from "@/lib/training/catalog";

import { CenterPageSkeleton } from "../_components/center-ui";

const FILTERS = [
  { key: "published", label: "Publiées" },
  { key: "draft", label: "Brouillons" },
  { key: "archived", label: "Archivées" },
];

/** Catalogue du centre : formations par statut, prochaine session et visibilité. */
export default function CenterTrainingsPage() {
  const [trainings, setTrainings] = useState(null);
  const [visibility, setVisibility] = useState({});
  const [labels, setLabels] = useState({});
  const [filter, setFilter] = useState("published");

  useEffect(() => {
    async function load() {
      const userId = await currentUserId();
      const [{ data, error }, { data: vis }, cats] = await Promise.all([
        supabase
          .from("trainings")
          .select(
            "id, title, category_code, status, updated_at, training_sessions(id, start_date, end_date, capacity, seats_taken, status)",
          )
          .eq("center_id", userId)
          .order("updated_at", { ascending: false }),
        supabase.rpc("center_training_visibility"),
        fetchCategories().catch(() => []),
      ]);
      if (error) toast.error("Impossible de charger vos formations.");
      const list = data ?? [];
      setTrainings(list);
      setVisibility(Object.fromEntries((vis ?? []).map((v) => [v.training_id, v])));
      setLabels(Object.fromEntries(cats.map((c) => [c.code, c.label])));
      // Aucune formation publiée mais des brouillons : on ouvre les brouillons
      if (!list.some((t) => t.status === "published") && list.some((t) => t.status === "draft")) setFilter("draft");
    }
    load();
  }, []);

  if (!trainings) return <CenterPageSkeleton />;

  const visible = trainings.filter((t) => t.status === filter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Mes formations</h1>
          <p className="text-muted-foreground text-sm">
            Créez vos formations, programmez leurs sessions et publiez-les.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/centre/formations/nouvelle">
            <Plus className="mr-1.5 size-4" aria-hidden="true" />
            Nouvelle formation
          </Link>
        </Button>
      </div>

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          {FILTERS.map((f) => (
            <TabsTrigger key={f.key} value={f.key}>
              {f.label} ({trainings.filter((t) => t.status === f.key).length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <BookOpen className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">Aucune formation {FILTERS.find((f) => f.key === filter).label.toLowerCase()}</p>
          {filter !== "archived" && (
            <p className="text-muted-foreground text-sm">
              Commencez par créer une formation, puis ajoutez ses sessions.
            </p>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((t) => {
            const next = upcomingSessions(t.training_sessions)[0];
            const vis = trainingVisibility(t, visibility[t.id]);
            return (
              <li key={t.id}>
                <Link
                  href={`/dashboard/centre/formations/${t.id}`}
                  className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{t.title}</p>
                    <p className="truncate text-muted-foreground text-sm">
                      {labels[t.category_code] ?? t.category_code}
                      {" · "}
                      {next
                        ? `Prochaine session : ${formatSessionDates(next.start_date, next.end_date)} (${next.seats_taken}/${next.capacity} inscrits)`
                        : "Aucune session à venir"}
                    </p>
                  </div>
                  <span className={`rounded-md px-2 py-0.5 font-medium text-xs ${toneClass(vis.tone)}`}>
                    {t.status === "published" ? vis.label : TRAINING_STATUS[t.status].label}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
