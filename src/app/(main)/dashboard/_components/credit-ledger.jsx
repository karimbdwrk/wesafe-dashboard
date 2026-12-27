"use client";

import { useCallback, useEffect, useState } from "react";

import { History, Loader2, MinusCircle } from "lucide-react";
import { toast } from "sonner";

import { CreditTokens } from "@/app/(main)/dashboard/_components/credit-tokens";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

/**
 * Registre des crédits Last Minute d'une entreprise (fiche admin) :
 * lots en cours (origine, reste, échéance, motif) et historique des mouvements.
 * Lecture avec la session de l'admin (RLS : is_wesafe_admin) ; « Retirer » un
 * lot offert via la RPC admin_revoke_credit_grant (droit « Gestes commerciaux »
 * / Modifier, motif obligatoire ; seuls les crédits offerts non utilisés).
 * Migration 20270205090000_credit_ledger de l'app. Rien ne s'affiche avant elle.
 * `refreshKey` : à changer pour relire (après un don) ; `onBalance(n)` reçoit
 * le nouveau solde après un retrait.
 */

const SOURCE_LABEL = {
  monthly_premium: "Premium du mois",
  purchase: "Achat",
  admin_grant: "Offert",
};

const KIND = {
  grant: { label: "Ajout", tone: "text-emerald-700 dark:text-emerald-400" },
  consume: { label: "Annonce Last Minute", tone: "text-foreground" },
  expire: { label: "Expiration", tone: "text-muted-foreground" },
  revoke: { label: "Retrait", tone: "text-red-700 dark:text-red-400" },
  refund: { label: "Remboursement", tone: "text-red-700 dark:text-red-400" },
  adjust: { label: "Ajustement", tone: "text-foreground" },
};

const HISTORY_PAGE = 20;

const shortDate = (iso) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dateTime = (iso) =>
  new Date(iso).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const isActive = (g) =>
  !g.expired_at && !g.revoked_at && g.remaining > 0 && (!g.expires_at || new Date(g.expires_at) > new Date());

export function CreditLedger({ companyId, refreshKey, onBalance }) {
  const access = useAdminAccess();
  const canRevoke = can(access, "gifts", "update");
  const [data, setData] = useState(null); // { grants, moves, more } | { unavailable: true }
  const [limit, setLimit] = useState(HISTORY_PAGE);
  const [revoking, setRevoking] = useState(null); // lot

  const load = useCallback(async () => {
    const [grants, moves] = await Promise.all([
      supabase
        .from("credit_grants")
        .select("id, source, quantity, remaining, expires_at, expired_at, revoked_at, reason, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("credit_transactions")
        .select("id, grant_id, kind, quantity, reason, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(limit + 1),
    ]);
    if (grants.error || moves.error) {
      setData({ unavailable: true });
      return;
    }
    setData({
      grants: grants.data ?? [],
      moves: (moves.data ?? []).slice(0, limit),
      more: (moves.data ?? []).length > limit,
    });
  }, [companyId, limit]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey relit le registre après un don
  useEffect(() => {
    load().catch(() => setData({ unavailable: true }));
  }, [load, refreshKey]);

  if (!data) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Lecture des crédits…
      </div>
    );
  }
  if (data.unavailable) return null;

  const active = data.grants.filter(isActive);
  const sourceOf = Object.fromEntries(data.grants.map((g) => [g.id, g.source]));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h4 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">Crédits disponibles</h4>
        {active.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucun crédit disponible.</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-xl border">
            {active.map((g) => (
              <li key={g.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-sm">
                    {SOURCE_LABEL[g.source] ?? g.source}
                    <span className="ml-2 text-muted-foreground tabular-nums">
                      {g.remaining} / {g.quantity}
                    </span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {g.expires_at ? `Jusqu'au ${shortDate(g.expires_at)}` : "Sans date de fin"}
                    {" · "}reçus le {shortDate(g.created_at)}
                  </p>
                  {g.reason && <p className="mt-0.5 truncate text-muted-foreground text-xs">« {g.reason} »</p>}
                </div>
                {canRevoke && g.source === "admin_grant" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="shrink-0 text-red-700 hover:text-red-700 dark:text-red-400"
                    onClick={() => setRevoking(g)}
                  >
                    <MinusCircle className="mr-1 size-3.5" aria-hidden="true" />
                    Retirer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground text-xs">
          Utilisés dans cet ordre : l&apos;échéance la plus proche d&apos;abord, puis les crédits sans date.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">Jetons (un par crédit)</h4>
        <CreditTokens companyId={companyId} refreshKey={`${refreshKey ?? ""}-${data.moves[0]?.id ?? ""}`} />
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="flex items-center gap-1.5 font-medium text-muted-foreground text-xs uppercase tracking-wide">
          <History className="size-3.5" aria-hidden="true" />
          Historique
        </h4>
        {data.moves.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucun mouvement.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.moves.map((m) => {
              const kind = KIND[m.kind] ?? { label: m.kind, tone: "" };
              const source = m.kind === "grant" && SOURCE_LABEL[sourceOf[m.grant_id]];
              return (
                <li key={m.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p>
                      {kind.label}
                      {source ? ` · ${source}` : ""}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {dateTime(m.created_at)}
                      {m.reason ? ` · ${m.reason}` : ""}
                    </p>
                  </div>
                  <span className={cn("shrink-0 font-medium tabular-nums", kind.tone)}>
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {data.more && (
          <Button size="sm" variant="ghost" className="w-fit" onClick={() => setLimit((l) => l + HISTORY_PAGE)}>
            Voir plus
          </Button>
        )}
      </div>

      <RevokeDialog
        grant={revoking}
        onClose={() => setRevoking(null)}
        onDone={async () => {
          setRevoking(null);
          const { data: company } = await supabase
            .from("companies")
            .select("last_minute_credits")
            .eq("id", companyId)
            .maybeSingle();
          if (company) onBalance?.(company.last_minute_credits ?? 0);
          load();
        }}
      />
    </div>
  );
}

function RevokeDialog({ grant, onClose, onDone }) {
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!grant) return;
    setQuantity(String(grant.remaining));
    setReason("");
  }, [grant]);

  const count = Number(quantity);
  const valid =
    !!grant && Number.isInteger(count) && count >= 1 && count <= grant.remaining && reason.trim().length > 0;

  async function submit(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    const { error } = await supabase.rpc("admin_revoke_credit_grant", {
      p_grant: grant.id,
      p_reason: reason.trim(),
      p_quantity: count,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message || "Retrait impossible.");
      return;
    }
    toast.success(`${count} crédit${count > 1 ? "s" : ""} retiré${count > 1 ? "s" : ""}`);
    onDone();
  }

  return (
    <Dialog open={!!grant} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Retirer des crédits offerts</DialogTitle>
            <DialogDescription>
              Seuls les crédits pas encore utilisés peuvent être retirés. L&apos;entreprise n&apos;est pas prévenue.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="revoke-quantity">Nombre de crédits (sur {grant?.remaining ?? 0} restants)</Label>
            <Input
              id="revoke-quantity"
              type="number"
              min={1}
              max={grant?.remaining ?? 1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-28"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="revoke-reason">Motif</Label>
            <Textarea
              id="revoke-reason"
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex. : offerts par erreur"
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" variant="destructive" disabled={!valid || saving}>
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Retirer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
