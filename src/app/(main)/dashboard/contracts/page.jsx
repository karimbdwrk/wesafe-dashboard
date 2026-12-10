"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Eye, FileDown, Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWithAuth } from "@/lib/supabase/auth-fetch";

/** État de signature d'un contrat (isSigned = candidat, isProSigned = entreprise). */
function contractState(c) {
  if (c.isSigned && c.isProSigned) return "signed";
  if (c.isSigned) return "waiting_company";
  if (c.isProSigned) return "waiting_candidate";
  return "sent";
}

const STATES = {
  signed: { label: "Signé", className: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300" },
  waiting_company: {
    label: "Attente entreprise",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  },
  waiting_candidate: {
    label: "Attente candidat",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  },
  sent: { label: "Non signé", className: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300" },
};

const STATE_FILTERS = [
  { value: "all", label: "Tous les contrats" },
  { value: "signed", label: "Signés" },
  { value: "pending", label: "En cours de signature" },
  { value: "sent", label: "Non signés" },
];

const formatDate = (value) => (value ? new Date(value).toLocaleDateString("fr-FR") : "—");

function ContractPreview({ contractId, onClose }) {
  const [contract, setContract] = useState(null);

  useEffect(() => {
    if (!contractId) return;
    setContract(null);
    getWithAuth(`/api/admin/contracts/${contractId}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setContract(body.contract);
      })
      .catch((e) => {
        toast.error(e.message || "Chargement du contrat impossible.");
        onClose();
      });
  }, [contractId, onClose]);

  return (
    <Dialog open={!!contractId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[85vh] max-w-4xl flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{contract?.job_title || "Contrat"}</DialogTitle>
          <DialogDescription>Texte du contrat tel que généré dans l&apos;app.</DialogDescription>
        </DialogHeader>
        {!contract ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        ) : contract.contract_html ? (
          // sandbox vide : aucun script ni formulaire du HTML stocké ne s'exécute
          <iframe
            title="Aperçu du contrat"
            sandbox=""
            srcDoc={contract.contract_html}
            className="w-full flex-1 rounded-md border bg-white"
          />
        ) : (
          <p className="text-muted-foreground text-sm">Ce contrat n&apos;a pas de texte enregistré.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function ContractsPage() {
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [previewId, setPreviewId] = useState(null);
  const closePreview = useCallback(() => setPreviewId(null), []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getWithAuth("/api/admin/contracts");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setContracts(body.contracts.map((c) => ({ ...c, state: contractState(c) })));
    } catch (e) {
      toast.error(e.message || "Chargement des contrats impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const signed = contracts.filter((c) => c.state === "signed").length;
    const pending = contracts.filter((c) => c.state === "waiting_company" || c.state === "waiting_candidate").length;
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const thisMonth = contracts.filter((c) => new Date(c.created_at) >= startOfMonth).length;
    return { total: contracts.length, signed, pending, thisMonth };
  }, [contracts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((c) => {
      if (stateFilter === "pending" && c.state !== "waiting_company" && c.state !== "waiting_candidate") return false;
      if (stateFilter !== "all" && stateFilter !== "pending" && c.state !== stateFilter) return false;
      if (!q) return true;
      return [c.job_title, c.company?.name, c.candidate?.name, c.contract_type]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [contracts, search, stateFilter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Contrats</h1>
          <p className="text-muted-foreground text-sm">Contrats générés par les entreprises dans l&apos;app.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Actualiser
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Contrats générés", value: counts.total },
          { label: "Signés des deux côtés", value: counts.signed },
          { label: "En cours de signature", value: counts.pending },
          { label: "Générés ce mois-ci", value: counts.thisMonth },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader>
              <CardDescription>{kpi.label}</CardDescription>
              <CardTitle className="font-semibold text-2xl tabular-nums">{loading ? "…" : kpi.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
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
            placeholder="Poste, entreprise, candidat…"
            className="pl-9"
          />
        </div>
        <Select value={stateFilter} onValueChange={setStateFilter}>
          <SelectTrigger className="sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATE_FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
        </div>
      ) : filtered.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Aucun contrat</EmptyTitle>
            <EmptyDescription>
              {contracts.length ? "Aucun contrat ne correspond à ces filtres." : "Aucun contrat n'a encore été généré."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Poste</TableHead>
                <TableHead>Entreprise</TableHead>
                <TableHead>Candidat</TableHead>
                <TableHead>Période</TableHead>
                <TableHead className="text-right">Taux horaire</TableHead>
                <TableHead>Signature</TableHead>
                <TableHead>Généré le</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <p className="font-medium">{c.job_title || "—"}</p>
                    {c.contract_type && <p className="text-muted-foreground text-xs">{c.contract_type}</p>}
                  </TableCell>
                  <TableCell>{c.company?.name ?? "—"}</TableCell>
                  <TableCell>{c.candidate?.name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {formatDate(c.start_date)}
                    {c.end_date ? ` → ${formatDate(c.end_date)}` : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.hourly_rate != null ? `${Number(c.hourly_rate).toFixed(2)} €` : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`border-0 ${STATES[c.state].className}`}>
                      {STATES[c.state].label}
                    </Badge>
                    {c.state === "signed" && c.signed_at_company && (
                      <p className="mt-1 text-muted-foreground text-xs">le {formatDate(c.signed_at_company)}</p>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {formatDate(c.generated_at ?? c.created_at)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setPreviewId(c.id)}>
                        <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
                        Voir
                      </Button>
                      {c.pdf_url && (
                        <Button variant="ghost" size="sm" asChild>
                          <a href={c.pdf_url} target="_blank" rel="noopener noreferrer">
                            <FileDown className="mr-1.5 size-3.5" aria-hidden="true" />
                            PDF
                          </a>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ContractPreview contractId={previewId} onClose={closePreview} />
    </div>
  );
}
