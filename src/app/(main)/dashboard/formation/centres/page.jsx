"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Globe, Loader2, Mail, MapPin, Phone, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";
import { CENTER_PLAN_LABELS, CENTER_STATUS, DOCUMENT_STATUS, errorMessage, formatDate } from "@/lib/training/training";

import { AccountModeration } from "../../_components/account-moderation";
import { GiftButton } from "../../_components/gift-dialog";
import { OnboardingReminder } from "../../_components/onboarding-reminder";
import { DocumentList, ReasonDialog, StatusBadge } from "../_components/training-ui";

const STATUS_FILTERS = [
  { value: "all", label: "Tous les statuts" },
  { value: "pending", label: "En attente" },
  { value: "verified", label: "Vérifiés" },
  { value: "rejected", label: "Refusés" },
  { value: "suspended", label: "Suspendus" },
  { value: "deleted", label: "Supprimés" },
];

/** Changements de statut proposés selon le statut actuel. */
const ACTIONS = {
  pending: ["verified", "rejected"],
  verified: ["suspended"],
  rejected: ["pending", "verified"],
  suspended: ["verified", "pending"],
};

const ACTION_LABELS = {
  verified: "Valider le centre",
  rejected: "Refuser",
  suspended: "Suspendre le centre",
  pending: "Remettre en attente",
};

const NEEDS_REASON = new Set(["rejected", "suspended"]);

function CenterSheet({ center, onClose, onStatusChanged }) {
  const access = useAdminAccess();
  const [documents, setDocuments] = useState(null);
  const [trainersCount, setTrainersCount] = useState(null);
  const [saving, setSaving] = useState(null);
  const [reasonFor, setReasonFor] = useState(null);
  // Connexion bloquée (Accès au compte) : le statut ne se change qu'après déblocage
  const [blocked, setBlocked] = useState(false);

  // Identifiant lu une seule fois avec `?.` : le React Compiler suit les dépendances au
  // niveau des propriétés et lirait `center.id` à chaque rendu, même panneau fermé (center = null).
  const centerId = center?.id;

  useEffect(() => {
    if (!centerId) return;
    setBlocked(false);
    setDocuments(null);
    setTrainersCount(null);
    Promise.all([
      supabase
        .from("training_center_documents")
        .select("id, type, file_path, issued_at, expires_at, status, rejection_reason, created_at")
        .eq("center_id", centerId)
        .order("created_at", { ascending: false }),
      supabase
        .from("center_trainers")
        .select("trainer_id", { count: "exact", head: true })
        .eq("center_id", centerId)
        .eq("status", "active"),
    ]).then(([docs, trainers]) => {
      if (docs.error) toast.error("Impossible de charger les documents du centre.");
      setDocuments(docs.data ?? []);
      setTrainersCount(trainers.count ?? 0);
    });
  }, [centerId]);

  async function setStatus(status, reason = null) {
    setSaving(status);
    const { error } = await supabase.rpc("admin_set_center_status", {
      p_center: centerId,
      p_status: status,
      p_reason: reason,
    });
    setSaving(null);
    if (error) {
      toast.error(errorMessage(error));
      return false;
    }
    toast.success("Statut du centre mis à jour, le centre est prévenu.");
    onStatusChanged();
    return true;
  }

  const address = center
    ? [center.street, center.address_complement, [center.postcode, center.city].filter(Boolean).join(" ")]
    : [];

  return (
    <Sheet open={!!center} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {center && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                {center.name}
                <StatusBadge map={CENTER_STATUS} status={center.status} />
              </SheetTitle>
              <SheetDescription>
                Offre {CENTER_PLAN_LABELS[center.subscription_status] ?? center.subscription_status} · inscrit le{" "}
                {formatDate(center.created_at)}
              </SheetDescription>
              <GiftButton
                type="center"
                id={center.id}
                name={center.name}
                className="mt-2 w-fit"
                onApplied={() => onStatusChanged()}
              />
            </SheetHeader>

            <div className="flex flex-col gap-6 px-4 pb-6">
              {center.rejection_reason && (
                <p className="rounded-lg bg-muted p-3 text-sm">
                  <span className="font-medium">Motif : </span>
                  {center.rejection_reason}
                </p>
              )}

              <section className="flex flex-col gap-2 text-sm">
                <p>
                  <span className="text-muted-foreground">SIRET</span> {center.siret || "—"} ·{" "}
                  <span className="text-muted-foreground">NDA</span> {center.nda_number || "—"}
                </p>
                {address.some(Boolean) && (
                  <p className="flex items-center gap-2">
                    <MapPin className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {address.filter(Boolean).join(", ")}
                  </p>
                )}
                {center.email && (
                  <a className="flex items-center gap-2 hover:underline" href={`mailto:${center.email}`}>
                    <Mail className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {center.email}
                  </a>
                )}
                {center.phone && (
                  <a className="flex items-center gap-2 hover:underline" href={`tel:${center.phone}`}>
                    <Phone className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {center.phone}
                  </a>
                )}
                {center.website && (
                  <a
                    className="flex items-center gap-2 hover:underline"
                    href={center.website.startsWith("http") ? center.website : `https://${center.website}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Globe className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {center.website}
                  </a>
                )}
                <p className="text-muted-foreground">
                  {trainersCount === null
                    ? "…"
                    : `${trainersCount} formateur${trainersCount > 1 ? "s" : ""} rattaché${trainersCount > 1 ? "s" : ""}`}
                </p>
              </section>

              <Separator />

              <section className="flex flex-col gap-3">
                <h3 className="font-semibold text-sm">Documents légaux</h3>
                {documents === null ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />
                ) : (
                  <DocumentList documents={documents} statusMap={DOCUMENT_STATUS} />
                )}
                <p className="text-muted-foreground text-xs">
                  Les documents en attente se valident dans « Validation formation ». Le centre ne peut être validé
                  qu&apos;avec ses 4 documents validés et non expirés.
                </p>
              </section>

              <Separator />

              {blocked ? (
                <section className="flex flex-col gap-1">
                  <h3 className="font-semibold text-sm">Statut du centre</h3>
                  <p className="text-muted-foreground text-xs">
                    Compte bloqué : débloquez d&apos;abord l&apos;accès ci-dessous. Le centre retrouvera alors son
                    statut d&apos;avant le blocage.
                  </p>
                </section>
              ) : (
                ACTIONS[center.status] &&
                can(access, "centers", "validate") && (
                  <section className="flex flex-col gap-3">
                    <div className="flex flex-col gap-0.5">
                      <h3 className="font-semibold text-sm">Statut du centre</h3>
                      {ACTIONS[center.status].includes("suspended") && (
                        <p className="text-muted-foreground text-xs">
                          Suspendre le centre masque ses formations ; il peut toujours se connecter pour régulariser sa
                          situation.
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ACTIONS[center.status].map((status) => (
                        <Button
                          key={status}
                          variant={
                            status === "verified" ? "default" : NEEDS_REASON.has(status) ? "destructive" : "outline"
                          }
                          size="sm"
                          disabled={!!saving}
                          onClick={() => (NEEDS_REASON.has(status) ? setReasonFor(status) : setStatus(status))}
                        >
                          {saving === status && <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />}
                          {ACTION_LABELS[status]}
                        </Button>
                      ))}
                    </div>
                  </section>
                )
              )}

              {/* Dossier incomplet : ce qui manque et relance (centre en attente) */}
              {center.status === "pending" && (
                <section className="flex flex-col gap-3">
                  <h3 className="font-semibold text-sm">Dossier d&apos;inscription</h3>
                  <OnboardingReminder
                    type="center"
                    id={center.id}
                    status={center.status}
                    canSend={can(access, "centers", "update")}
                  />
                </section>
              )}

              {/* Droit « Supprimer » des centres (la route le vérifie aussi) */}
              {can(access, "centers", "delete") && (
                <AccountModeration
                  type="center"
                  title="Accès au compte"
                  hint="Bloquer l'accès suspend aussi le centre et empêche toute connexion, dans l'app comme sur le site."
                  id={center.id}
                  status={center.status}
                  deletionDate={center.deletion_date}
                  onChange={() => onStatusChanged()}
                  onBlockedChange={setBlocked}
                />
              )}
            </div>

            <ReasonDialog
              open={!!reasonFor}
              onOpenChange={(open) => !open && setReasonFor(null)}
              title={reasonFor === "suspended" ? "Suspendre le centre" : "Refuser le centre"}
              description={
                reasonFor === "suspended"
                  ? "Ses formations ne seront plus visibles tant que le centre est suspendu."
                  : center.name
              }
              confirmLabel={reasonFor === "suspended" ? "Suspendre" : "Refuser"}
              onConfirm={(reason) => setStatus(reasonFor, reason)}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Liste des centres de formation (admin). */
export default function TrainingCentersPage() {
  const [centers, setCenters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("training_centers")
      // Toutes les colonnes : deletion_date n'existe qu'une fois la migration de suppression appliquée
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(errorMessage(error, "Impossible de charger les centres."));
    setCenters(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Fiche demandée par l'URL (?centre=<id>), par ex. depuis l'accueil
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("centre");
    if (id) setSelectedId(id);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return centers.filter(
      (c) =>
        (status === "all" || c.status === status) &&
        (!q || [c.name, c.city, c.siret, c.email].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [centers, search, status]);

  const selected = centers.find((c) => c.id === selectedId) ?? null;
  const pendingCount = centers.filter((c) => c.status === "pending").length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Centres de formation</h1>
          <p className="text-muted-foreground text-sm">
            {centers.length} centre{centers.length > 1 ? "s" : ""}
            {pendingCount > 0 && ` · ${pendingCount} en attente`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Actualiser
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nom, ville, SIRET, email…"
            className="pl-9"
            aria-label="Rechercher un centre"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-48" aria-label="Filtrer par statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && centers.length === 0 ? (
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      ) : filtered.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Aucun centre</EmptyTitle>
            <EmptyDescription>Aucun centre ne correspond à ces critères.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Centre</TableHead>
                <TableHead className="hidden md:table-cell">Ville</TableHead>
                <TableHead className="hidden lg:table-cell">SIRET</TableHead>
                <TableHead>Offre</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="hidden md:table-cell">Inscription</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => setSelectedId(c.id)}>
                  <TableCell className="font-medium">
                    <button
                      type="button"
                      className="text-left hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(c.id);
                      }}
                    >
                      {c.name}
                    </button>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{c.city || "—"}</TableCell>
                  <TableCell className="hidden font-mono text-xs lg:table-cell">{c.siret || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {CENTER_PLAN_LABELS[c.subscription_status] ?? c.subscription_status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge map={CENTER_STATUS} status={c.status} />
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatDate(c.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <CenterSheet center={selected} onClose={() => setSelectedId(null)} onStatusChanged={load} />
    </div>
  );
}
