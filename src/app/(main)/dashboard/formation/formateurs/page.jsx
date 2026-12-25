"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ChevronLeft, ChevronRight, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  DetailSection,
  ListGroup,
  PageHeader,
  Pill,
  SearchField,
  Segmented,
  SelectableRow,
  SplitView,
} from "@/app/(main)/dashboard/_components/space-ui";
import {
  Avatar,
  CheckRow,
  ChipButton,
  DetailHeader,
  InfoList,
  Missing,
} from "@/app/(main)/dashboard/users/_components/users-browser";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { formatPhone } from "@/lib/phone";
import { supabase } from "@/lib/supabase/supabaseClient";
import { documentLabel, errorMessage, formatDate, openTrainingDocument } from "@/lib/training/training";

import { ReasonDialog, RemoveTrainerDialog } from "../_components/training-ui";

/*
 * Formateurs (back-office), même interface que les pages Candidats, Entreprises
 * et Centres : liste (recherche, filtre « En attente ») et fiche où se prennent
 * les décisions — justificatifs et spécialités. Toutes les règles (pièce
 * d'identité validée avant une spécialité, échéance, groupes de spécialités)
 * sont appliquées en base par les RPC admin_review_*.
 */

const PAGE_SIZE = 15;
const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const fullName = (profile) => [profile?.firstname, profile?.lastname].filter(Boolean).join(" ") || "Sans nom";

const CHIP = {
  pending: { chip: "pending", label: "À vérifier" },
  verified: { chip: "verified", label: "Validé" },
  rejected: { chip: "rejected", label: "Refusé" },
  expired: { chip: "rejected", label: "Expiré" },
};

const SPECIALTY_CHIP = {
  pending: { chip: "pending", label: "À valider" },
  verified: { chip: "verified", label: "Validée" },
  rejected: { chip: "rejected", label: "Refusée" },
  expired: { chip: "rejected", label: "Expirée" },
};

const ID_STATUS = {
  verified: { chip: "verified", label: "Validée" },
  pending: { chip: "pending", label: "À vérifier" },
  rejected: { chip: "rejected", label: "Refusée" },
};

/**
 * Une ligne par spécialité : catégories regroupées sous leur catégorie de tête
 * (SST + MAC SST…), qui porte la décision (voir trainerSpecialties côté candidat).
 */
function groupSpecialties(rows, labels, groups) {
  const groupOf = Object.fromEntries(groups.map((g) => [g.category_code, g]));
  const seen = new Map();
  for (const row of rows) {
    const group = groupOf[row.category_code];
    const leader = group?.leader_code ?? row.category_code;
    if (seen.has(leader)) continue;
    const leaderRow = rows.find((r) => r.category_code === leader) ?? row;
    const members = groups.filter((g) => g.leader_code === leader).map((g) => g.category_code);
    seen.set(leader, {
      code: leader,
      members: members.length ? members : [leader],
      label: group?.label ?? labels[leader] ?? leader,
      status: leaderRow.status,
      expires_at: leaderRow.expires_at,
      rejection_reason: leaderRow.rejection_reason,
    });
  }
  return [...seen.values()];
}

/** Version la plus récente de chaque justificatif (type + catégorie). */
function currentDocuments(documents) {
  const seen = new Map();
  for (const doc of documents) {
    const key = `${doc.doc_type}:${doc.category_code ?? ""}`;
    if (!seen.has(key)) seen.set(key, doc); // documents triés du plus récent au plus ancien
  }
  return [...seen.values()];
}

const isPendingTrainer = (trainer) =>
  trainer.specialties.some((s) => s.status === "pending") || trainer.documents.some((d) => d.status === "pending");

const docHint = (doc, labels) =>
  [
    doc.category_code ? (labels[doc.category_code] ?? doc.category_code) : "Toutes les spécialités",
    doc.status === "rejected" && doc.rejection_reason
      ? `Refusé : ${doc.rejection_reason}`
      : doc.expires_at
        ? `jusqu'au ${formatDate(doc.expires_at)}`
        : doc.issued_at && `obtenu le ${formatDate(doc.issued_at)}`,
  ]
    .filter(Boolean)
    .join(" · ");

// ─── Décisions ──────────────────────────────────────────────────────────────

/** Un justificatif : consultation, et décision s'il est en attente. */
function TrainerDocumentDialog({ doc, labels, canValidate, open, onOpenChange, onDone }) {
  const [saving, setSaving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const label = documentLabel(doc.doc_type);

  async function review(approve, reason = null) {
    setSaving(true);
    const { error } = await supabase.rpc("admin_review_trainer_document", {
      p_document: doc.id,
      p_approve: approve,
      p_reason: reason,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return false;
    }
    toast.success(approve ? "Justificatif validé, le formateur est prévenu." : "Justificatif refusé.");
    onOpenChange(false);
    onDone();
    return true;
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              {doc.category_code
                ? (labels[doc.category_code] ?? doc.category_code)
                : "Valable pour toutes les spécialités"}
            </DialogDescription>
          </DialogHeader>
          <InfoList
            rows={[
              ["Envoyé le", formatDate(doc.created_at)],
              ["Numéro", doc.number],
              ["Obtenu le", doc.issued_at && formatDate(doc.issued_at)],
              ["Valable jusqu'au", doc.expires_at && formatDate(doc.expires_at)],
              ["Motif du refus", doc.status === "rejected" ? doc.rejection_reason : null],
            ]}
          />
          <Button
            variant="outline"
            className="w-fit rounded-full"
            onClick={() => openTrainingDocument(doc.file_path, label)}
          >
            <Eye className="mr-1.5 size-4" aria-hidden="true" />
            Voir le document
          </Button>
          {doc.status === "pending" && canValidate && (
            <DialogFooter className="gap-2">
              <Button
                variant="destructive"
                className="rounded-full"
                disabled={saving}
                onClick={() => setRejecting(true)}
              >
                Refuser
              </Button>
              <Button className="rounded-full" disabled={saving} onClick={() => review(true)}>
                {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                Valider le justificatif
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={`Refuser : ${label}`}
        description="Le formateur verra ce motif et pourra envoyer un nouveau justificatif."
        onConfirm={(reason) => review(false, reason)}
      />
    </>
  );
}

/** Une spécialité : pièces qui la justifient, et décision si elle est en attente. */
function SpecialtyDialog({
  specialty,
  documents,
  idStatus,
  labels,
  canValidate,
  trainerId,
  open,
  onOpenChange,
  onDone,
  onOpenDoc,
  onOpenCandidate,
}) {
  const [saving, setSaving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const related = documents.filter((d) => !d.category_code || specialty.members.includes(d.category_code));
  const id = ID_STATUS[idStatus];

  async function review(approve, reason = null) {
    setSaving(true);
    const { error } = await supabase.rpc("admin_review_trainer_category", {
      p_trainer: trainerId,
      p_category: specialty.code,
      p_approve: approve,
      p_reason: reason,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return false;
    }
    toast.success(approve ? "Spécialité validée, le formateur est prévenu." : "Spécialité refusée.");
    onOpenChange(false);
    onDone();
    return true;
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{specialty.label}</DialogTitle>
            <DialogDescription>
              Validez d&apos;abord la pièce d&apos;identité et les justificatifs : l&apos;échéance de la spécialité est
              celle du justificatif validé qui expire le plus tôt.
            </DialogDescription>
          </DialogHeader>
          <ListGroup>
            <CheckRow label="Pièce d'identité" hint="Vérifiée dans la fiche candidat">
              <ChipButton
                status={id?.chip ?? "none"}
                label={id?.label ?? "Non envoyée"}
                title="Ouvrir la fiche candidat"
                onClick={onOpenCandidate}
              />
            </CheckRow>
            {related.length === 0 ? (
              <CheckRow label="Justificatifs" hint="Aucun justificatif envoyé pour cette spécialité">
                <Missing>—</Missing>
              </CheckRow>
            ) : (
              related.map((doc) => (
                <CheckRow key={doc.id} label={documentLabel(doc.doc_type)} hint={docHint(doc, labels)}>
                  <ChipButton
                    status={CHIP[doc.status]?.chip ?? "none"}
                    label={CHIP[doc.status]?.label ?? doc.status}
                    onClick={() => onOpenDoc(doc.id)}
                  />
                </CheckRow>
              ))
            )}
          </ListGroup>
          {specialty.status === "rejected" && specialty.rejection_reason && (
            <p className="rounded-xl bg-muted p-3 text-sm">
              <span className="font-medium">Motif du refus : </span>
              {specialty.rejection_reason}
            </p>
          )}
          {specialty.status === "pending" && canValidate && (
            <DialogFooter className="gap-2">
              <Button
                variant="destructive"
                className="rounded-full"
                disabled={saving}
                onClick={() => setRejecting(true)}
              >
                Refuser
              </Button>
              <Button className="rounded-full" disabled={saving} onClick={() => review(true)}>
                {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                Valider la spécialité
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <ReasonDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={`Refuser : ${specialty.label}`}
        description="Le formateur verra ce motif."
        onConfirm={(reason) => review(false, reason)}
      />
    </>
  );
}

// ─── Fiche ──────────────────────────────────────────────────────────────────

function TrainerDetail({ trainer, labels, onChanged, onRemoved }) {
  const access = useAdminAccess();
  const router = useRouter();
  const [centers, setCenters] = useState(null);
  const [openSpecialty, setOpenSpecialty] = useState(null);
  const [openDocId, setOpenDocId] = useState(null);
  const [removing, setRemoving] = useState(false);
  const canValidate = can(access, "trainers", "validate");
  const profile = trainer.profiles ?? {};
  const name = fullName(profile);

  useEffect(() => {
    supabase
      .from("center_trainers")
      .select("status, source, started_at, ended_at, training_centers(id, name)")
      .eq("trainer_id", trainer.id)
      .order("started_at", { ascending: false })
      .then(({ data }) => setCenters(data ?? []));
  }, [trainer.id]);

  const specialty = trainer.specialties.find((s) => s.code === openSpecialty);
  const doc = trainer.documents.find((d) => d.id === openDocId);

  return (
    <div>
      <DetailHeader
        avatar={<Avatar url={profile.avatar_url} name={name} className="size-16 text-lg" />}
        title={name}
        lines={[
          [profile.email, profile.phone && formatPhone(profile.phone)].filter(Boolean).join(" · "),
          `Formateur depuis le ${formatDate(trainer.created_at)}`,
        ]}
      />

      <DetailSection title="Spécialités">
        <ListGroup>
          <CheckRow label="Pièce d'identité" hint="Vérifiée dans la fiche candidat">
            <ChipButton
              status={ID_STATUS[profile.id_verification_status]?.chip ?? "none"}
              label={ID_STATUS[profile.id_verification_status]?.label ?? "Non envoyée"}
              title="Ouvrir la fiche candidat"
              onClick={() => router.push(`/dashboard/candidats?id=${trainer.id}`)}
            />
          </CheckRow>
          {trainer.specialties.length === 0 ? (
            <CheckRow
              label="Aucune spécialité demandée"
              hint="Le formateur ajoute ses spécialités dans l'app ou sur le site"
            >
              {null}
            </CheckRow>
          ) : (
            trainer.specialties.map((s) => (
              <CheckRow
                key={s.code}
                label={s.label}
                hint={
                  s.status === "rejected"
                    ? s.rejection_reason && `Refusée : ${s.rejection_reason}`
                    : s.expires_at && `Valable jusqu'au ${formatDate(s.expires_at)}`
                }
              >
                <ChipButton
                  status={SPECIALTY_CHIP[s.status]?.chip ?? "none"}
                  label={SPECIALTY_CHIP[s.status]?.label ?? s.status}
                  onClick={() => setOpenSpecialty(s.code)}
                />
              </CheckRow>
            ))
          )}
        </ListGroup>
      </DetailSection>

      <DetailSection title="Justificatifs">
        {trainer.documents.length === 0 ? (
          <Missing>Aucun justificatif envoyé.</Missing>
        ) : (
          <ListGroup>
            {trainer.documents.map((d) => (
              <CheckRow key={d.id} label={documentLabel(d.doc_type)} hint={docHint(d, labels)}>
                <ChipButton
                  status={CHIP[d.status]?.chip ?? "none"}
                  label={CHIP[d.status]?.label ?? d.status}
                  onClick={() => setOpenDocId(d.id)}
                />
              </CheckRow>
            ))}
          </ListGroup>
        )}
      </DetailSection>

      <DetailSection title="Informations">
        <InfoList
          rows={[
            ["Ville", profile.city],
            ["Expérience", trainer.years_experience != null && plural(trainer.years_experience, "an")],
            ["Statut", trainer.status === "suspended" ? "Suspendu" : null],
          ]}
        />
      </DetailSection>

      <DetailSection title="Centres">
        {centers === null ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
        ) : centers.length === 0 ? (
          <Missing>Rattaché à aucun centre.</Missing>
        ) : (
          <ListGroup>
            {centers.map((link) => (
              <CheckRow
                key={`${link.training_centers?.id}-${link.started_at}`}
                label={
                  link.training_centers?.id ? (
                    <Link
                      href={`/dashboard/formation/centres?id=${link.training_centers.id}`}
                      className="hover:underline"
                    >
                      {link.training_centers.name}
                    </Link>
                  ) : (
                    "Centre"
                  )
                }
                hint={
                  (link.status === "active"
                    ? `Depuis le ${formatDate(link.started_at)}`
                    : `Jusqu'au ${formatDate(link.ended_at)}`) + (link.source === "recruitment" ? " · recruté" : "")
                }
              >
                {link.status !== "active" && <Pill className="bg-muted text-muted-foreground">Terminé</Pill>}
              </CheckRow>
            ))}
          </ListGroup>
        )}
      </DetailSection>

      {trainer.bio && (
        <DetailSection title="Présentation">
          <p className="whitespace-pre-line text-sm leading-relaxed">{trainer.bio}</p>
        </DetailSection>
      )}

      {can(access, "trainers", "delete") && (
        <DetailSection title="Statut de formateur">
          <p className="text-muted-foreground text-sm">
            Compte créé par erreur ? La personne reste candidate, ses données de formateur sont supprimées.
          </p>
          <Button
            variant="outline"
            className="mt-3 w-fit rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setRemoving(true)}
          >
            Retirer le statut de formateur
          </Button>
        </DetailSection>
      )}

      {specialty && (
        <SpecialtyDialog
          key={specialty.code}
          specialty={specialty}
          documents={trainer.documents}
          idStatus={profile.id_verification_status}
          labels={labels}
          canValidate={canValidate}
          trainerId={trainer.id}
          open={!!openSpecialty && !openDocId}
          onOpenChange={(o) => !o && setOpenSpecialty(null)}
          onDone={onChanged}
          onOpenDoc={setOpenDocId}
          onOpenCandidate={() => router.push(`/dashboard/candidats?id=${trainer.id}`)}
        />
      )}
      {doc && (
        <TrainerDocumentDialog
          key={doc.id}
          doc={doc}
          labels={labels}
          canValidate={canValidate}
          open={!!openDocId}
          onOpenChange={(o) => !o && setOpenDocId(null)}
          onDone={onChanged}
        />
      )}
      <RemoveTrainerDialog
        open={removing}
        onOpenChange={setRemoving}
        trainerId={trainer.id}
        name={name}
        onRemoved={onRemoved}
      />
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function TrainersPage() {
  const [trainers, setTrainers] = useState(null);
  const [labels, setLabels] = useState({});
  const [search, setSearch] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [page, setPage] = useState(0);
  const listTopRef = useRef(null);

  const load = useCallback(async () => {
    const [trainersRes, statusesRes, docsRes, categoriesRes, groupsRes] = await Promise.all([
      supabase
        .from("trainers")
        .select(
          "id, bio, years_experience, status, created_at, profiles(firstname, lastname, email, phone, city, avatar_url, id_verification_status)",
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("trainer_category_status")
        .select("trainer_id, category_code, status, expires_at, rejection_reason"),
      supabase
        .from("trainer_documents")
        .select(
          "id, trainer_id, doc_type, category_code, file_path, number, issued_at, expires_at, status, rejection_reason, created_at",
        )
        .order("created_at", { ascending: false }),
      supabase.from("training_categories").select("code, label"),
      supabase.from("trainer_specialty_groups").select("category_code, leader_code, label"),
    ]);
    const error = trainersRes.error ?? statusesRes.error ?? docsRes.error;
    if (error) toast.error(errorMessage(error, "Impossible de charger les formateurs."));
    const categoryLabels = Object.fromEntries((categoriesRes.data ?? []).map((c) => [c.code, c.label]));
    const groups = groupsRes.data ?? [];
    const byTrainer = (rows) => {
      const map = {};
      for (const row of rows ?? []) {
        map[row.trainer_id] ??= [];
        map[row.trainer_id].push(row);
      }
      return map;
    };
    const statuses = byTrainer(statusesRes.data);
    const docs = byTrainer(docsRes.data);
    setLabels(categoryLabels);
    setTrainers(
      (trainersRes.data ?? []).map((t) => ({
        ...t,
        specialties: groupSpecialties(statuses[t.id] ?? [], categoryLabels, groups),
        documents: currentDocuments(docs[t.id] ?? []),
      })),
    );
  }, []);

  useEffect(() => {
    load();
    // Fiche demandée par l'URL (?id=<id>), filtre ?filtre=en-attente
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    if (id) {
      setSelectedId(id);
      setMobileOpen(true);
    }
    if (params.get("filtre") === "en-attente") setPendingOnly(true);
  }, [load]);

  const all = trainers ?? [];
  const pending = useMemo(() => all.filter(isPendingTrainer), [all]);
  const query = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const source = pendingOnly ? pending : all;
    if (!query) return source;
    return source.filter((t) =>
      [fullName(t.profiles), t.profiles?.city, t.profiles?.email, ...t.specialties.map((s) => s.label)].some((v) =>
        v?.toLowerCase().includes(query),
      ),
    );
  }, [all, pending, pendingOnly, query]);

  // Premier formateur de la liste sélectionné par défaut (comme une boîte mail)
  const current = visible.find((t) => t.id === selectedId) ?? (selectedId ? null : visible[0]) ?? null;

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageIndex = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE);
  const goToPage = (next) => {
    setPage(next);
    listTopRef.current?.scrollIntoView({ block: "nearest" });
  };

  if (trainers === null) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="h-[28rem] animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Formateurs"
        description={`${plural(all.length, "formateur")}${
          pending.length
            ? ` · ${plural(pending.length, "formateur attend", "formateurs attendent")} une vérification`
            : ""
        }. La vérification se fait par spécialité.`}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Segmented
          label="Filtrer les formateurs"
          value={pendingOnly ? "pending" : "all"}
          onChange={(v) => {
            setPendingOnly(v === "pending");
            setPage(0);
          }}
          options={[
            { key: "all", label: "Tous" },
            { key: "pending", label: "En attente", count: pending.length },
          ]}
        />
        <SearchField
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(0);
          }}
          placeholder="Nom, ville, e-mail ou spécialité"
          className="md:ml-auto md:w-72"
        />
      </div>

      <div className="flex min-h-0 flex-col lg:h-[calc(100dvh-15rem)] lg:min-h-[32rem]">
        <SplitView
          detailLabel="Fiche formateur"
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          empty={
            <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
              Sélectionnez un formateur.
            </div>
          }
          detail={
            current && (
              <TrainerDetail
                key={current.id}
                trainer={current}
                labels={labels}
                onChanged={load}
                onRemoved={() => {
                  setTrainers((list) => list.filter((t) => t.id !== current.id));
                  setSelectedId(null);
                  setMobileOpen(false);
                }}
              />
            )
          }
          list={
            visible.length === 0 ? (
              <p className="py-10 text-center text-muted-foreground text-sm">
                {query
                  ? "Aucun résultat pour cette recherche."
                  : pendingOnly
                    ? "Aucun formateur en attente : tout est à jour."
                    : "Aucun formateur."}
              </p>
            ) : (
              <>
                <div ref={listTopRef} aria-hidden="true" />
                <ListGroup>
                  {pageRows.map((t) => {
                    const verified = t.specialties.filter((s) => s.status === "verified");
                    return (
                      <SelectableRow
                        key={t.id}
                        selected={current?.id === t.id}
                        onSelect={() => {
                          setSelectedId(t.id);
                          setMobileOpen(true);
                        }}
                        leading={<Avatar url={t.profiles?.avatar_url} name={fullName(t.profiles)} className="mt-0.5" />}
                        title={fullName(t.profiles)}
                        trailing={
                          isPendingTrainer(t) ? (
                            <Pill className="bg-amber-500/12 text-amber-700 dark:text-amber-300">À vérifier</Pill>
                          ) : t.status === "suspended" ? (
                            <Pill className="bg-red-500/10 text-red-700 dark:text-red-400">Suspendu</Pill>
                          ) : null
                        }
                        subtitle={
                          t.specialties.length
                            ? t.specialties.map((s) => s.label).join(" · ")
                            : t.profiles?.city || "Aucune spécialité"
                        }
                        badges={
                          verified.length ? (
                            <Pill className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                              {plural(verified.length, "spécialité validée", "spécialités validées")}
                            </Pill>
                          ) : null
                        }
                        meta={`Formateur depuis le ${formatDate(t.created_at)}`}
                      />
                    );
                  })}
                </ListGroup>
                {pageCount > 1 && (
                  <nav
                    aria-label="Pagination"
                    className="sticky bottom-0 flex items-center justify-between gap-3 rounded-full border border-border/60 bg-background/85 py-1 pr-1 pl-4 shadow-xs backdrop-blur-md supports-[backdrop-filter]:bg-background/70"
                  >
                    <p className="text-muted-foreground text-sm tabular-nums">
                      {pageIndex * PAGE_SIZE + 1}–{pageIndex * PAGE_SIZE + pageRows.length} sur {visible.length}
                    </p>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        disabled={pageIndex === 0}
                        onClick={() => goToPage(pageIndex - 1)}
                        aria-label="Page précédente"
                      >
                        <ChevronLeft className="size-4" aria-hidden="true" />
                      </Button>
                      <span className="min-w-14 text-center text-sm tabular-nums" aria-live="polite">
                        {pageIndex + 1} / {pageCount}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        disabled={pageIndex >= pageCount - 1}
                        onClick={() => goToPage(pageIndex + 1)}
                        aria-label="Page suivante"
                      >
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </nav>
                )}
              </>
            )
          }
        />
      </div>
    </div>
  );
}
