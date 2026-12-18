"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { Loader2, Phone, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";
import { DOCUMENT_STATUS, errorMessage, fetchCategoryLabels, formatDate } from "@/lib/training/training";

import { DocumentList, RemoveTrainerDialog, StatusBadge } from "../_components/training-ui";

const fullName = (profile) => [profile?.firstname, profile?.lastname].filter(Boolean).join(" ") || "Sans nom";

function TrainerSheet({ trainer, categoryLabels, onClose, onRemoved }) {
  const access = useAdminAccess();
  const [documents, setDocuments] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [centers, setCenters] = useState(null);

  // Voir CenterSheet : `trainer.id` lu une seule fois, le panneau est rendu fermé avec trainer = null.
  const trainerId = trainer?.id;

  useEffect(() => {
    if (!trainerId) return;
    setDocuments(null);
    setCenters(null);
    Promise.all([
      supabase
        .from("trainer_documents")
        .select(
          "id, doc_type, category_code, file_path, number, issued_at, expires_at, status, rejection_reason, created_at",
        )
        .eq("trainer_id", trainerId)
        .order("created_at", { ascending: false }),
      supabase
        .from("center_trainers")
        .select("status, source, started_at, ended_at, training_centers(name)")
        .eq("trainer_id", trainerId)
        .order("started_at", { ascending: false }),
    ]).then(([docs, links]) => {
      if (docs.error || links.error) toast.error("Impossible de charger la fiche du formateur.");
      setDocuments(docs.data ?? []);
      setCenters(links.data ?? []);
    });
  }, [trainerId]);

  return (
    <Sheet open={!!trainer} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {trainer && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                {fullName(trainer.profiles)}
                {trainer.status === "suspended" && <Badge variant="destructive">Suspendu</Badge>}
              </SheetTitle>
              <SheetDescription>
                Formateur depuis le {formatDate(trainer.created_at)}
                {trainer.years_experience != null && ` · ${trainer.years_experience} an(s) d'expérience`}
              </SheetDescription>
            </SheetHeader>

            <div className="flex flex-col gap-6 px-4 pb-6">
              {trainer.profiles?.phone && (
                <a className="flex items-center gap-2 text-sm hover:underline" href={`tel:${trainer.profiles.phone}`}>
                  <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  {trainer.profiles.phone}
                </a>
              )}
              {trainer.bio && <p className="whitespace-pre-line text-sm">{trainer.bio}</p>}

              <section className="flex flex-col gap-3">
                <h3 className="font-semibold text-sm">Spécialités</h3>
                {trainer.specialties.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Aucune spécialité demandée.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {trainer.specialties.map((s) => (
                      <li key={s.category_code} className="flex items-center justify-between gap-3 text-sm">
                        <span>
                          {categoryLabels[s.category_code] ?? s.category_code}
                          {s.expires_at && (
                            <span className="text-muted-foreground"> · jusqu&apos;au {formatDate(s.expires_at)}</span>
                          )}
                        </span>
                        <StatusBadge map={DOCUMENT_STATUS} status={s.status} />
                      </li>
                    ))}
                  </ul>
                )}
                {trainer.specialties.some((s) => s.status === "pending") && (
                  <Link href="/dashboard/formation/validation" className="text-primary text-xs hover:underline">
                    Examiner les spécialités en attente →
                  </Link>
                )}
              </section>

              <Separator />

              <section className="flex flex-col gap-3">
                <h3 className="font-semibold text-sm">Pièces déposées</h3>
                {documents === null ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
                ) : (
                  <DocumentList documents={documents} statusMap={DOCUMENT_STATUS} categoryLabels={categoryLabels} />
                )}
              </section>

              <Separator />

              <section className="flex flex-col gap-3">
                <h3 className="font-semibold text-sm">Centres</h3>
                {centers === null ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
                ) : centers.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Rattaché à aucun centre.</p>
                ) : (
                  <ul className="flex flex-col gap-2 text-sm">
                    {centers.map((link) => (
                      <li key={`${link.training_centers?.name}-${link.started_at}`} className="flex justify-between">
                        <span>{link.training_centers?.name ?? "Centre"}</span>
                        <span className="text-muted-foreground">
                          {link.status === "active"
                            ? `depuis le ${formatDate(link.started_at)}`
                            : `jusqu'au ${formatDate(link.ended_at)}`}
                          {link.source === "recruitment" && " · recruté"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {can(access, "trainers", "delete") && (
                <>
                  <Separator />

                  <section className="flex flex-col gap-2">
                    <h3 className="font-semibold text-sm">Compte créé par erreur ?</h3>
                    <p className="text-muted-foreground text-sm">
                      Retirer le statut de formateur : la personne reste candidate, ses données de formateur sont
                      supprimées.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-fit text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setRemoving(true)}
                    >
                      Retirer le statut de formateur
                    </Button>
                  </section>
                </>
              )}
            </div>
            <RemoveTrainerDialog
              open={removing}
              onOpenChange={setRemoving}
              trainerId={trainer.id}
              name={fullName(trainer.profiles)}
              onRemoved={onRemoved}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Liste des formateurs et de leurs spécialités (admin, consultation). */
export default function TrainersPage() {
  const [trainers, setTrainers] = useState([]);
  const [categoryLabels, setCategoryLabels] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [trainersRes, statusesRes, labels] = await Promise.all([
      supabase
        .from("trainers")
        .select("id, bio, years_experience, status, created_at, profiles(firstname, lastname, phone, city)")
        .order("created_at", { ascending: false }),
      supabase.from("trainer_category_status").select("trainer_id, category_code, status, expires_at"),
      fetchCategoryLabels(),
    ]);
    if (trainersRes.error || statusesRes.error) {
      toast.error(errorMessage(trainersRes.error ?? statusesRes.error, "Impossible de charger les formateurs."));
    }
    const byTrainer = {};
    for (const s of statusesRes.data ?? []) {
      byTrainer[s.trainer_id] ??= [];
      byTrainer[s.trainer_id].push(s);
    }
    setTrainers((trainersRes.data ?? []).map((t) => ({ ...t, specialties: byTrainer[t.id] ?? [] })));
    setCategoryLabels(labels);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trainers;
    return trainers.filter((t) =>
      [fullName(t.profiles), t.profiles?.city, ...t.specialties.map((s) => categoryLabels[s.category_code])].some((v) =>
        v?.toLowerCase().includes(q),
      ),
    );
  }, [trainers, search, categoryLabels]);

  const selected = trainers.find((t) => t.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Formateurs</h1>
          <p className="text-muted-foreground text-sm">
            {trainers.length} formateur{trainers.length > 1 ? "s" : ""}. La vérification se fait par spécialité.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Actualiser
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Nom, ville, spécialité…"
          className="pl-9"
          aria-label="Rechercher un formateur"
        />
      </div>

      {loading && trainers.length === 0 ? (
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      ) : filtered.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Aucun formateur</EmptyTitle>
            <EmptyDescription>Aucun formateur ne correspond à cette recherche.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Formateur</TableHead>
                <TableHead className="hidden md:table-cell">Ville</TableHead>
                <TableHead>Spécialités</TableHead>
                <TableHead className="hidden md:table-cell">Inscription</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((t) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setSelectedId(t.id)}>
                  <TableCell className="font-medium">
                    <button
                      type="button"
                      className="text-left hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(t.id);
                      }}
                    >
                      {fullName(t.profiles)}
                    </button>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{t.profiles?.city || "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {t.specialties.length === 0 && <span className="text-muted-foreground text-xs">—</span>}
                      {t.specialties.map((s) => (
                        <StatusBadge
                          key={s.category_code}
                          map={{
                            [s.status]: {
                              ...DOCUMENT_STATUS[s.status],
                              label: `${categoryLabels[s.category_code] ?? s.category_code}`,
                            },
                          }}
                          status={s.status}
                        />
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatDate(t.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t px-4 py-2 text-muted-foreground text-xs">
            Couleur des spécialités : vert validée, orange en attente, rouge refusée, gris expirée.
          </p>
        </div>
      )}

      <TrainerSheet
        trainer={selected}
        categoryLabels={categoryLabels}
        onClose={() => setSelectedId(null)}
        onRemoved={() => {
          setTrainers((list) => list.filter((t) => t.id !== selected?.id));
          setSelectedId(null);
        }}
      />
    </div>
  );
}
