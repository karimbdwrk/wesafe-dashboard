"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { BookOpen, Plus } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  Pill,
  Segmented,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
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

import { TrainingFormDialog } from "./_components/training-form";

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
  const [formOpen, setFormOpen] = useState(false);
  const router = useRouter();

  // ?nouvelle=1 (accueil du centre, ancienne page /nouvelle) : ouvre directement la modale
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("nouvelle") !== "1") return;
    setFormOpen(true);
    router.replace("/dashboard/centre/formations", { scroll: false });
  }, [router]);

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

  if (!trainings) return <PageSkeleton />;

  const visible = trainings.filter((t) => t.status === filter);

  const newButton = (
    <Button className="rounded-full" onClick={() => setFormOpen(true)}>
      <Plus className="mr-1 size-4" aria-hidden="true" />
      Nouvelle formation
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mes formations"
        description="Créez vos formations, programmez leurs sessions et publiez-les dans le catalogue WeSafe."
        actions={newButton}
      />

      <Segmented
        label="Filtrer les formations"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f) => ({ ...f, count: trainings.filter((t) => t.status === f.key).length }))}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={`Aucune formation ${FILTERS.find((f) => f.key === filter).label.toLowerCase()}`}
          description={
            filter !== "archived" ? "Commencez par créer une formation, puis ajoutez ses sessions." : undefined
          }
          action={filter !== "archived" && trainings.length === 0 ? newButton : undefined}
        />
      ) : (
        <ListGroup>
          {visible.map((t) => {
            const next = upcomingSessions(t.training_sessions)[0];
            const vis = trainingVisibility(t, visibility[t.id]);
            return (
              <ListRow
                key={t.id}
                href={`/dashboard/centre/formations/${t.id}`}
                icon={BookOpen}
                title={t.title}
                subtitle={[
                  labels[t.category_code] ?? t.category_code,
                  next
                    ? `Prochaine session : ${formatSessionDates(next.start_date, next.end_date)} · ${next.seats_taken}/${next.capacity} inscrits`
                    : "Aucune session à venir",
                ].join(" · ")}
                trailing={
                  <Pill className={toneClass(vis.tone)}>
                    {t.status === "published" ? vis.label : TRAINING_STATUS[t.status].label}
                  </Pill>
                }
              />
            );
          })}
        </ListGroup>
      )}

      <TrainingFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        // Brouillon créé : fiche de la formation, prête pour sa première session
        onSaved={(id) => router.push(`/dashboard/centre/formations/${id}?session=1`)}
      />
    </div>
  );
}
