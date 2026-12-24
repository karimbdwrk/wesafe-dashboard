"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { Check, ChevronRight, FileDown, FileText, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import {
  DetailSection,
  ListGroup,
  PageHeader,
  PageSkeleton,
  SearchField,
  Segmented,
  SelectableRow,
  SplitView,
  Stat,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { FactList } from "@/app/(main)/dashboard/users/_components/review-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { openStorageFile } from "@/lib/storage/signed-url";
import { getWithAuth } from "@/lib/supabase/auth-fetch";
import { cn } from "@/lib/utils";

/**
 * Contrats (super admin) : chiffres clés, liste des contrats générés par les
 * entreprises et fiche détaillée (signatures, parties, conditions, texte).
 * Les données passent par /api/admin/contracts : jamais les instantanés
 * complets (numéro de sécurité sociale, pièces d'identité).
 */

const PAGE_SIZE = 60;

/** État de signature d'un contrat (isSigned = candidat, isProSigned = entreprise). */
function contractState(c) {
  if (c.isSigned && c.isProSigned) return "signed";
  if (c.isSigned) return "waiting_company";
  if (c.isProSigned) return "waiting_candidate";
  return "sent";
}

const STATES = {
  signed: { label: "Signé", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  waiting_company: { label: "Attente entreprise", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  waiting_candidate: { label: "Attente candidat", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  sent: { label: "Non signé", className: "bg-muted text-muted-foreground" },
};

const FILTERS = [
  { key: "all", label: "Tous" },
  { key: "pending", label: "En attente" },
  { key: "signed", label: "Signés" },
  { key: "sent", label: "Non signés" },
];

const isPending = (c) => c.state === "waiting_company" || c.state === "waiting_candidate";
const matchesFilter = (c, f) => f === "all" || (f === "pending" ? isPending(c) : c.state === f);

const dateShort = (v) => (v ? new Date(v).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : null);
const dateLong = (v) =>
  v ? new Date(v).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;
const dateTime = (v) =>
  v
    ? new Date(v).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
const eur = (n) => Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const contractType = (t) => (t ? (t.length <= 4 ? t.toUpperCase() : t) : null);

function period(c) {
  const start = dateShort(c.start_date);
  const end = dateShort(c.end_date);
  if (start && end) return `Du ${start} au ${end}`;
  if (start) return `À partir du ${start}`;
  return null;
}

/** Délai entre la génération et la dernière signature, en jours. */
function signatureDelay(c) {
  const last = Math.max(new Date(c.signed_at_candidate || 0), new Date(c.signed_at_company || 0));
  const from = new Date(c.generated_at ?? c.created_at);
  return last > 0 ? Math.max(0, (last - from) / 864e5) : null;
}

function formatDelay(days) {
  if (days == null) return "—";
  if (days < 1) {
    const hours = Math.round(days * 24);
    return hours < 1 ? "< 1 h" : `${hours} h`;
  }
  return `${days.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j`;
}

function Avatar({ url, name, square, className }) {
  const [failed, setFailed] = useState(null);
  const letters =
    (name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "?";
  const shape = square ? "rounded-[22%]" : "rounded-full";
  if (url && failed !== url) {
    return (
      // biome-ignore lint/performance/noImgElement: image Supabase Storage
      <img
        src={url}
        alt=""
        onError={() => setFailed(url)}
        className={cn("size-9 shrink-0 bg-white object-cover", shape, square && "border border-border/60", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center bg-primary/10 font-semibold text-primary text-xs",
        shape,
        className,
      )}
    >
      {letters}
    </span>
  );
}

function PartyRow({ leading, label, name, href }) {
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-muted-foreground text-xs">{label}</span>
        <span className="block truncate font-medium text-sm">{name}</span>
      </span>
      {href && <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3 text-left outline-none";
  return (
    <li>
      {href ? (
        <Link
          href={href}
          className={cn(cls, "transition-colors hover:bg-muted/50 focus-visible:bg-muted/70 active:bg-muted")}
        >
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/** Étapes : génération, signature du candidat, signature de l'entreprise. */
function SignatureSteps({ contract: c }) {
  const steps = [
    { label: "Contrat généré par l'entreprise", done: true, at: c.generated_at ?? c.created_at },
    { label: "Signé par le candidat", done: !!c.isSigned, at: c.signed_at_candidate },
    { label: "Signé par l'entreprise", done: !!c.isProSigned, at: c.signed_at_company },
  ];
  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && (
            <span
              className={cn(
                "absolute top-7 bottom-0.5 left-[0.6875rem] w-px",
                s.done && steps[i + 1].done ? "bg-emerald-500/40" : "bg-border",
              )}
              aria-hidden="true"
            />
          )}
          <span
            className={cn(
              "relative flex size-6 shrink-0 items-center justify-center rounded-full",
              s.done ? "bg-emerald-500 text-white" : "border-2 border-border border-dashed bg-background",
            )}
            aria-hidden="true"
          >
            {s.done && <Check className="size-3.5" strokeWidth={3} />}
          </span>
          <div className="min-w-0 pt-0.5">
            <p className={cn("font-medium text-sm", !s.done && "text-muted-foreground")}>{s.label}</p>
            <p className="text-muted-foreground text-xs">
              {s.done ? (dateTime(s.at) ?? "Date non enregistrée") : "En attente"}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ContractDetail({ contract: c, onRead }) {
  const hours = Number(c.total_hours) || null;
  const rate = c.hourly_rate != null ? Number(c.hourly_rate) : null;
  const days =
    c.start_date && c.end_date ? Math.round((new Date(c.end_date) - new Date(c.start_date)) / 864e5) + 1 : null;

  return (
    <article className="flex flex-col">
      <header className="flex flex-col gap-3 px-6 pt-6 pb-5 max-lg:pr-14">
        <div className="flex items-center gap-2.5">
          <Avatar url={c.company?.avatar} name={c.company?.name} square className="size-7" />
          <span className="truncate font-medium text-muted-foreground text-sm">{c.company?.name || "Entreprise"}</span>
        </div>
        <h2 className="font-semibold text-[1.375rem] leading-tight tracking-[-0.02em]">{c.job_title || "Contrat"}</h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
          <StatusPill map={STATES} status={c.state} />
          {contractType(c.contract_type) && <span>{contractType(c.contract_type)}</span>}
          {period(c) && <span>{period(c)}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button size="sm" className="rounded-full" onClick={() => onRead(c)}>
            <FileText className="mr-1.5 size-3.5" aria-hidden="true" />
            Lire le contrat
          </Button>
          {c.pdf_url && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => openStorageFile(c.pdf_url, "Contrat")}
            >
              <FileDown className="mr-1.5 size-3.5" aria-hidden="true" />
              PDF signé
            </Button>
          )}
        </div>
      </header>

      <DetailSection title="Signatures">
        <SignatureSteps contract={c} />
      </DetailSection>

      <DetailSection title="Parties">
        <ListGroup>
          <PartyRow
            leading={<Avatar url={c.candidate?.avatar} name={c.candidate?.name} className="size-8" />}
            label="Salarié"
            name={c.candidate?.name ?? "Candidat supprimé"}
            href={c.candidate_id && c.candidate ? `/dashboard/users?candidat=${c.candidate_id}` : null}
          />
          <PartyRow
            leading={<Avatar url={c.company?.avatar} name={c.company?.name} square className="size-8" />}
            label="Employeur"
            name={c.company?.name ?? "Entreprise supprimée"}
            href={c.company_id && c.company ? `/dashboard/users?entreprise=${c.company_id}` : null}
          />
        </ListGroup>
      </DetailSection>

      <DetailSection title="Conditions">
        <FactList
          items={[
            { label: "Type de contrat", value: contractType(c.contract_type) },
            { label: "Début", value: dateLong(c.start_date) },
            { label: "Fin", value: dateLong(c.end_date) },
            days && { label: "Durée", value: `${days} jour${days > 1 ? "s" : ""}` },
            hours && { label: "Heures prévues", value: `${hours.toLocaleString("fr-FR")} h` },
            rate != null && { label: "Taux horaire brut", value: eur(rate) },
            rate != null && hours && { label: "Rémunération brute estimée", value: eur(rate * hours) },
          ]}
        />
      </DetailSection>
    </article>
  );
}

/** Texte du contrat tel que généré dans l'app (HTML isolé dans une iframe sans droits). */
function ContractReader({ contract, onClose }) {
  const [text, setText] = useState(null);

  useEffect(() => {
    if (!contract) return;
    setText(null);
    getWithAuth(`/api/admin/contracts/${contract.id}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setText(body.contract);
      })
      .catch((e) => {
        toast.error(e.message || "Chargement du contrat impossible.");
        onClose();
      });
  }, [contract, onClose]);

  return (
    <Dialog open={!!contract} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(92dvh,60rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-3xl"
      >
        <header className="flex shrink-0 items-center gap-3 border-border/60 border-b px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate font-semibold text-[0.9375rem]">
              {contract?.job_title || "Contrat"}
            </DialogTitle>
            <DialogDescription className="truncate text-xs">
              {[contract?.company?.name, contract?.candidate?.name].filter(Boolean).join(" · ")}
            </DialogDescription>
          </div>
          {(text?.pdf_url ?? contract?.pdf_url) && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => openStorageFile(text?.pdf_url ?? contract.pdf_url, "Contrat")}
            >
              <FileDown className="mr-1.5 size-3.5" aria-hidden="true" />
              PDF
            </Button>
          )}
          <DialogClose
            aria-label="Fermer"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 active:opacity-60"
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </header>
        <div className="flex min-h-0 flex-1 bg-muted/40 p-3 sm:p-5">
          {!text ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
            </div>
          ) : text.contract_html ? (
            // sandbox vide : aucun script ni formulaire du HTML stocké ne s'exécute
            <iframe
              title="Texte du contrat"
              sandbox=""
              srcDoc={text.contract_html}
              className="w-full flex-1 rounded-xl border border-border/60 bg-white shadow-sm"
            />
          ) : (
            <p className="m-auto text-muted-foreground text-sm">Ce contrat n'a pas de texte enregistré.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ContractsAdmin() {
  const [contracts, setContracts] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selectedId, setSelectedId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reading, setReading] = useState(null);
  const closeReader = useCallback(() => setReading(null), []);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await getWithAuth("/api/admin/contracts");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setContracts(body.contracts.map((c) => ({ ...c, state: contractState(c) })));
    } catch (e) {
      toast.error(e.message || "Chargement des contrats impossible.");
      setContracts((prev) => prev ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const list = contracts ?? [];
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const signed = list.filter((c) => c.state === "signed");
    const delays = signed.map(signatureDelay).filter((d) => d != null);
    return {
      total: list.length,
      thisMonth: list.filter((c) => new Date(c.generated_at ?? c.created_at) >= startOfMonth).length,
      signed: signed.length,
      waitingCompany: list.filter((c) => c.state === "waiting_company").length,
      waitingCandidate: list.filter((c) => c.state === "waiting_candidate").length,
      unsigned: list.filter((c) => c.state === "sent").length,
      delay: delays.length ? delays.sort((a, b) => a - b)[Math.floor(delays.length / 2)] : null,
    };
  }, [contracts]);

  if (!contracts) return <PageSkeleton />;

  const counts = Object.fromEntries(
    FILTERS.map((f) => [f.key, f.key === "all" ? null : contracts.filter((c) => matchesFilter(c, f.key)).length]),
  );
  const query = search.trim().toLowerCase();
  const visible = contracts.filter(
    (c) =>
      matchesFilter(c, filter) &&
      (!query ||
        [c.job_title, c.company?.name, c.candidate?.name, c.contract_type].some((v) =>
          v?.toLowerCase().includes(query),
        )),
  );
  const current = contracts.find((c) => c.id === selectedId) ?? (visible[0] && !selectedId ? visible[0] : null);
  const pending = stats.waitingCompany + stats.waitingCandidate;

  const select = (id) => {
    setSelectedId(id);
    setMobileOpen(true);
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Contrats"
        description="Contrats de travail générés par les entreprises dans l'app, et leur avancement de signature."
        actions={
          <Button variant="ghost" size="sm" className="rounded-full" onClick={load} disabled={refreshing}>
            <RefreshCw className={cn("mr-1.5 size-3.5", refreshing && "animate-spin")} aria-hidden="true" />
            Actualiser
          </Button>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Chiffres clés">
        <Stat
          label="Contrats générés"
          value={stats.total.toLocaleString("fr-FR")}
          detail={`${stats.thisMonth} ce mois-ci`}
        />
        <Stat
          label="Signés des deux côtés"
          value={stats.signed.toLocaleString("fr-FR")}
          detail={stats.total ? `${Math.round((stats.signed / stats.total) * 100)} % des contrats` : "—"}
        />
        <Stat
          label="En attente de signature"
          value={pending.toLocaleString("fr-FR")}
          detail={
            pending
              ? `${stats.waitingCandidate} côté candidat · ${stats.waitingCompany} côté entreprise`
              : `${stats.unsigned} jamais signé${stats.unsigned > 1 ? "s" : ""}`
          }
          tone={pending ? "warning" : undefined}
        />
        <Stat
          label="Délai de signature"
          value={formatDelay(stats.delay)}
          detail={stats.delay != null ? "Médiane, de la génération à la 2ᵉ signature" : "Aucun contrat signé"}
        />
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Segmented
            label="Signature"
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
            placeholder="Poste, entreprise ou candidat"
            className="lg:ml-auto lg:w-72"
          />
        </div>

        <div className="flex min-h-0 flex-col lg:h-[calc(100dvh-12rem)] lg:min-h-[32rem]">
          <SplitView
            detailLabel="Contrat"
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            empty={
              <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
                Sélectionnez un contrat.
              </div>
            }
            detail={current && <ContractDetail key={current.id} contract={current} onRead={setReading} />}
            list={
              visible.length === 0 ? (
                <p className="py-10 text-center text-muted-foreground text-sm">
                  {contracts.length === 0
                    ? "Aucun contrat n'a encore été généré."
                    : query
                      ? "Aucun contrat ne correspond à cette recherche."
                      : "Aucun contrat dans cette catégorie."}
                </p>
              ) : (
                <>
                  <ListGroup>
                    {visible.slice(0, limit).map((c) => (
                      <SelectableRow
                        key={c.id}
                        selected={current?.id === c.id}
                        onSelect={() => select(c.id)}
                        leading={<Avatar url={c.company?.avatar} name={c.company?.name} square className="mt-0.5" />}
                        title={c.job_title || "Contrat"}
                        trailing={<StatusPill map={STATES} status={c.state} />}
                        subtitle={[c.company?.name, c.candidate?.name].filter(Boolean).join(" · ")}
                        meta={[period(c), `généré le ${dateShort(c.generated_at ?? c.created_at)}`]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                    ))}
                  </ListGroup>
                  {visible.length > limit && (
                    <Button
                      variant="ghost"
                      className="self-center rounded-full text-muted-foreground"
                      onClick={() => setLimit((l) => l + PAGE_SIZE)}
                    >
                      Afficher {Math.min(PAGE_SIZE, visible.length - limit)} de plus
                    </Button>
                  )}
                </>
              )
            }
          />
        </div>
      </section>

      <ContractReader contract={reading} onClose={closeReader} />
    </div>
  );
}
