"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ChevronLeft, ChevronRight, School } from "lucide-react";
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
  AccountStatusPanel,
  centerRecap,
  DocumentRecap,
} from "@/app/(main)/dashboard/users/_components/account-review";
import {
  DecisionPicker,
  ReasonField,
  ReviewContent,
  ReviewNote,
} from "@/app/(main)/dashboard/users/_components/review-dialog";
import {
  Avatar,
  CheckRow,
  ChipButton,
  DetailHeader,
  InfoList,
  Missing,
} from "@/app/(main)/dashboard/users/_components/users-browser";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { formatPhone } from "@/lib/phone";
import { supabase } from "@/lib/supabase/supabaseClient";
import { CENTER_DOCUMENTS, formatNda, formatSiret, getCurrentCenterDocument } from "@/lib/training/center";
import { CENTER_PLAN_LABELS, errorMessage, formatDate } from "@/lib/training/training";

import { AccountModeration } from "../../_components/account-moderation";
import { GiftButton } from "../../_components/gift-dialog";
import { OnboardingReminder } from "../../_components/onboarding-reminder";
import { PaymentHistory } from "../../_components/payment-history";
import { isFeminineLabel, TrainingDocumentDialog } from "../_components/document-review";
import { RecyclingStats } from "../_components/recycling-stats";

/*
 * Centres de formation (back-office), même interface que les pages Candidats
 * et Entreprises : liste (recherche, filtre « En attente ») et fiche où se
 * prennent les décisions — statut du centre et documents légaux.
 */

const PAGE_SIZE = 15;
const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

const CENTER_CHIP = {
  pending: { chip: "pending", label: "À valider" },
  verified: { chip: "verified", label: "Vérifié" },
  rejected: { chip: "rejected", label: "Refusé" },
  suspended: { chip: "suspended", label: "Suspendu" },
  deleted: { chip: "none", label: "Supprimé" },
};

const DOC_CHIP = {
  pending: { chip: "pending", label: "À vérifier" },
  verified: { chip: "verified", label: "Validé" },
  rejected: { chip: "rejected", label: "Refusé" },
  expired: { chip: "rejected", label: "Expiré" },
};

/** Changements de statut proposés selon le statut actuel. */
const ACTIONS = {
  pending: ["verified", "rejected"],
  verified: ["suspended"],
  rejected: ["pending", "verified"],
  suspended: ["verified", "pending"],
};

const NEEDS_REASON = new Set(["rejected", "suspended"]);

/** Centre à traiter : statut en attente ou un document à vérifier. */
const isPendingCenter = (center, docs) =>
  center.status === "pending" || docs.some((d) => d.center_id === center.id && d.status === "pending");

// ─── Décisions ──────────────────────────────────────────────────────────────

const STATUS_DECISIONS = {
  pending: { label: "En attente", description: "Le centre reste en cours de vérification." },
  verified: { label: "Vérifié", description: "Le centre peut publier ses formations." },
  rejected: { label: "Refusé", description: "Le motif est envoyé au centre." },
  suspended: {
    label: "Suspendu",
    description: "Ses formations sont masquées ; il peut toujours se connecter pour régulariser sa situation.",
  },
};

/** Statut du centre : statut actuel et changements possibles (motif pour refuser / suspendre). */
function CenterStatusDialog({ center, documents, open, onOpenChange, onDone }) {
  const [selected, setSelected] = useState(center.status);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) {
      setSelected(center.status);
      setReason("");
    }
  }, [open, center.status]);

  const keys = [center.status, ...(ACTIONS[center.status] ?? [])];
  const options = Object.keys(STATUS_DECISIONS)
    .filter((k) => keys.includes(k))
    .map((k) => ({ key: k, label: STATUS_DECISIONS[k].label }));
  const needsReason = NEEDS_REASON.has(selected);

  async function save() {
    const { error } = await supabase.rpc("admin_set_center_status", {
      p_center: center.id,
      p_status: selected,
      p_reason: needsReason ? reason.trim() : null,
    });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("Statut du centre mis à jour, le centre est prévenu.");
    onOpenChange(false);
    onDone();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ReviewContent
        icon={School}
        title="Statut du centre"
        subtitle={center.name}
        module="centers"
        onSave={save}
        canSave={selected !== center.status && (!needsReason || !!reason.trim())}
      >
        <DocumentRecap
          groups={centerRecap(CENTER_DOCUMENTS, documents)}
          note="Le centre ne peut être validé qu'avec tous ses documents légaux validés et non expirés."
        />
        {center.rejection_reason && center.status !== "verified" && (
          <ReviewNote tone="warning">Motif actuel : {center.rejection_reason}</ReviewNote>
        )}
        <div className="flex flex-col gap-2">
          <DecisionPicker value={selected} onChange={setSelected} options={options} current={center.status} />
          <p className="px-1 text-muted-foreground text-xs">{STATUS_DECISIONS[selected]?.description}</p>
        </div>
        {needsReason && (
          <ReasonField
            label={selected === "suspended" ? "Motif de la suspension" : "Motif du refus"}
            value={reason}
            onChange={setReason}
            placeholder="Expliquer la raison au centre…"
            required
          />
        )}
      </ReviewContent>
    </Dialog>
  );
}

// ─── Fiche ──────────────────────────────────────────────────────────────────

function CenterDetail({ center, documents, onChanged, onCenterChange }) {
  const access = useAdminAccess();
  const [trainersCount, setTrainersCount] = useState(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [openDoc, setOpenDoc] = useState(null);
  // Connexion bloquée (Accès au compte) : le statut ne se change qu'après déblocage
  const [blocked, setBlocked] = useState(false);
  const status = CENTER_CHIP[center.status];
  const canValidate = can(access, "centers", "validate");

  useEffect(() => {
    supabase
      .from("center_trainers")
      .select("trainer_id", { count: "exact", head: true })
      .eq("center_id", center.id)
      .eq("status", "active")
      .then(({ count }) => setTrainersCount(count ?? 0));
  }, [center.id]);

  const address = [center.street, center.address_complement, [center.postcode, center.city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  const statusChangeable = ACTIONS[center.status] && canValidate && !blocked;
  const docDef = openDoc && CENTER_DOCUMENTS.find((d) => d.code === openDoc);
  const docOpen = openDoc && getCurrentCenterDocument(documents, openDoc);

  return (
    <div>
      <DetailHeader
        avatar={<Avatar url={center.logo_url} name={center.name} square className="size-16 text-lg" />}
        title={center.name || "Centre de formation"}
        lines={[
          [center.email, center.phone && formatPhone(center.phone)].filter(Boolean).join(" · "),
          center.created_at && `Inscrit le ${formatDate(center.created_at)}`,
        ]}
      />

      <AccountStatusPanel
        status={status}
        hint="Un centre vérifié peut publier ses formations."
        groups={centerRecap(CENTER_DOCUMENTS, documents)}
        onReview={statusChangeable ? () => setStatusOpen(true) : undefined}
        disabledHint={
          blocked
            ? "Compte bloqué : débloquez l'accès pour changer le statut."
            : !canValidate
              ? "Vous n'avez pas le droit de valider les centres."
              : null
        }
      />

      <DetailSection title="Documents légaux">
        <ListGroup>
          {CENTER_DOCUMENTS.map((def) => {
            const doc = getCurrentCenterDocument(documents, def.code);
            const chip = doc && DOC_CHIP[doc.status];
            return (
              <CheckRow
                key={def.code}
                label={def.label}
                hint={
                  doc?.status === "rejected"
                    ? doc.rejection_reason && `Refusé : ${doc.rejection_reason}`
                    : doc?.expires_at
                      ? `Valable jusqu'au ${formatDate(doc.expires_at)}`
                      : doc?.issued_at
                        ? `Émis le ${formatDate(doc.issued_at)}`
                        : null
                }
              >
                {chip ? (
                  <ChipButton status={chip.chip} label={chip.label} onClick={() => setOpenDoc(def.code)} />
                ) : (
                  <Missing>Non envoyé</Missing>
                )}
              </CheckRow>
            );
          })}
        </ListGroup>
      </DetailSection>

      <DetailSection title="Informations">
        <InfoList
          rows={[
            ["SIRET", center.siret && formatSiret(center.siret)],
            ["Déclaration d'activité (NDA)", center.nda_number && formatNda(center.nda_number)],
            ["Adresse", address],
            [
              "Site web",
              center.website && (
                <a
                  key="web"
                  href={center.website.startsWith("http") ? center.website : `https://${center.website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {center.website.replace(/^https?:\/\//, "")}
                </a>
              ),
            ],
            ["Formateurs rattachés", trainersCount === null ? "…" : String(trainersCount)],
          ]}
        />
      </DetailSection>

      <DetailSection title="Abonnement">
        <InfoList rows={[["Offre", CENTER_PLAN_LABELS[center.subscription_status] ?? "Standard"]]} />
        <GiftButton type="center" id={center.id} name={center.name} className="mt-3 w-fit" onApplied={onChanged} />
      </DetailSection>

      <DetailSection title="Recyclages ciblés">
        <RecyclingStats centerId={center.id} plan={center.subscription_status} />
      </DetailSection>

      <DetailSection title="Paiements">
        <PaymentHistory account="center" accountId={center.id} refreshKey={center.subscription_status} compact />
      </DetailSection>

      {center.description && (
        <DetailSection title="Présentation">
          <p className="whitespace-pre-line text-sm leading-relaxed">{center.description}</p>
        </DetailSection>
      )}

      {center.status === "pending" && (
        <DetailSection title="Dossier d'inscription">
          <OnboardingReminder
            type="center"
            id={center.id}
            status={center.status}
            canSend={can(access, "centers", "update")}
          />
        </DetailSection>
      )}

      {can(access, "centers", "delete") && (
        <DetailSection title="Accès au compte">
          <AccountModeration
            as="div"
            type="center"
            hint="Bloquer l'accès suspend aussi le centre et empêche toute connexion, dans l'app comme sur le site."
            id={center.id}
            status={center.status}
            deletionDate={center.deletion_date}
            onChange={({ status: next, deletion_date }) => onCenterChange({ status: next, deletion_date })}
            onBlockedChange={setBlocked}
          />
        </DetailSection>
      )}

      <CenterStatusDialog
        center={center}
        documents={documents}
        open={statusOpen}
        onOpenChange={setStatusOpen}
        onDone={onChanged}
      />
      {docDef && docOpen && (
        <TrainingDocumentDialog
          key={docOpen.id}
          kind="center"
          doc={docOpen}
          title={docDef.label}
          subtitle={[center.name, docDef.description].filter(Boolean).join(" · ")}
          feminine={isFeminineLabel(docDef.label)}
          open={!!openDoc}
          onOpenChange={(o) => !o && setOpenDoc(null)}
          onDone={onChanged}
        />
      )}
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function TrainingCentersPage() {
  const [centers, setCenters] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [search, setSearch] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [page, setPage] = useState(0);
  const listTopRef = useRef(null);

  const load = useCallback(async () => {
    const [{ data, error }, { data: docs }] = await Promise.all([
      // Toutes les colonnes : deletion_date n'existe qu'une fois la migration de suppression appliquée
      supabase
        .from("training_centers")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("training_center_documents")
        .select("id, center_id, type, file_path, issued_at, expires_at, status, rejection_reason, created_at")
        .order("created_at", { ascending: false }),
    ]);
    if (error) toast.error(errorMessage(error, "Impossible de charger les centres."));
    setCenters(data ?? []);
    setDocuments(docs ?? []);
  }, []);

  useEffect(() => {
    load();
    // Fiche demandée par l'URL (?id=<id>, ancien ?centre=<id>), filtre ?filtre=en-attente
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || params.get("centre");
    if (id) {
      setSelectedId(id);
      setMobileOpen(true);
    }
    if (params.get("filtre") === "en-attente") setPendingOnly(true);
  }, [load]);

  const all = centers ?? [];
  const pending = useMemo(() => all.filter((c) => isPendingCenter(c, documents)), [all, documents]);
  const query = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const source = pendingOnly ? pending : all;
    if (!query) return source;
    return source.filter((c) => [c.name, c.city, c.siret, c.email].some((v) => v?.toLowerCase().includes(query)));
  }, [all, pending, pendingOnly, query]);

  // Premier centre de la liste sélectionné par défaut (comme une boîte mail)
  const current = visible.find((c) => c.id === selectedId) ?? (selectedId ? null : visible[0]) ?? null;
  const currentDocs = useMemo(
    () => (current ? documents.filter((d) => d.center_id === current.id) : []),
    [documents, current],
  );

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageIndex = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE);
  const goToPage = (next) => {
    setPage(next);
    listTopRef.current?.scrollIntoView({ block: "nearest" });
  };

  if (centers === null) {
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
        title="Centres de formation"
        description={`${plural(all.length, "centre")}${
          pending.length ? ` · ${plural(pending.length, "centre attend", "centres attendent")} une vérification` : ""
        }.`}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Segmented
          label="Filtrer les centres"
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
          placeholder="Nom, ville, SIRET ou e-mail"
          className="md:ml-auto md:w-72"
        />
      </div>

      <div className="flex min-h-0 flex-col lg:h-[calc(100dvh-15rem)] lg:min-h-[32rem]">
        <SplitView
          detailLabel="Fiche centre"
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          empty={
            <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
              Sélectionnez un centre.
            </div>
          }
          detail={
            current && (
              <CenterDetail
                key={current.id}
                center={current}
                documents={currentDocs}
                onChanged={load}
                onCenterChange={(patch) =>
                  setCenters((prev) => prev.map((c) => (c.id === current.id ? { ...c, ...patch } : c)))
                }
              />
            )
          }
          list={
            visible.length === 0 ? (
              <p className="py-10 text-center text-muted-foreground text-sm">
                {query
                  ? "Aucun résultat pour cette recherche."
                  : pendingOnly
                    ? "Aucun centre en attente : tout est à jour."
                    : "Aucun centre."}
              </p>
            ) : (
              <>
                <div ref={listTopRef} aria-hidden="true" />
                <ListGroup>
                  {pageRows.map((c) => {
                    const toReview = isPendingCenter(c, documents);
                    const plan =
                      c.subscription_status !== "center_standard" && CENTER_PLAN_LABELS[c.subscription_status];
                    return (
                      <SelectableRow
                        key={c.id}
                        selected={current?.id === c.id}
                        onSelect={() => {
                          setSelectedId(c.id);
                          setMobileOpen(true);
                        }}
                        leading={<Avatar url={c.logo_url} name={c.name} square className="mt-0.5" />}
                        title={c.name || "Centre de formation"}
                        trailing={
                          c.status === "deleted" ? (
                            <Pill className="bg-muted text-muted-foreground">Supprimé</Pill>
                          ) : toReview ? (
                            <Pill className="bg-amber-500/12 text-amber-700 dark:text-amber-300">À vérifier</Pill>
                          ) : c.status === "rejected" || c.status === "suspended" ? (
                            <Pill className="bg-red-500/10 text-red-700 dark:text-red-400">
                              {c.status === "rejected" ? "Refusé" : "Suspendu"}
                            </Pill>
                          ) : null
                        }
                        subtitle={c.city ? `${c.city}${c.department_code ? ` (${c.department_code})` : ""}` : c.email}
                        badges={plan ? <Pill className="bg-primary/10 text-primary">{plan}</Pill> : null}
                        meta={c.created_at && `Inscrit le ${formatDate(c.created_at)}`}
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
