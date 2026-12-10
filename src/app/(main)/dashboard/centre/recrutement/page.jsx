"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { Briefcase, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/lib/supabase/supabaseClient";
import { contractLabel, currentUserId, JOB_OFFER_STATUS, locationLabel } from "@/lib/training/catalog";

import { StatusBadge } from "../../formation/_components/training-ui";
import { CenterPageSkeleton } from "../_components/center-ui";

const FILTERS = [
  { key: "published", label: "Publiées" },
  { key: "draft", label: "Brouillons" },
  { key: "closed", label: "Clôturées" },
];

/** Offres « Formateur … » du centre (publication réservée à l'offre Premium). */
export default function CenterJobOffersPage() {
  const [offers, setOffers] = useState(null);
  const [canRecruit, setCanRecruit] = useState(true);
  const [filter, setFilter] = useState("published");

  useEffect(() => {
    async function load() {
      const userId = await currentUserId();
      const [{ data, error }, { data: usage }] = await Promise.all([
        supabase
          .from("trainer_job_offers")
          .select("id, title, status, contract_type, location_type, city, updated_at, trainer_job_applications(status)")
          .eq("center_id", userId)
          .order("updated_at", { ascending: false }),
        supabase.rpc("center_subscription_usage"),
      ]);
      if (error) toast.error("Impossible de charger vos offres.");
      const list = data ?? [];
      setOffers(list);
      setCanRecruit((Array.isArray(usage) ? usage[0] : usage)?.can_recruit ?? true);
      if (!list.some((o) => o.status === "published") && list.some((o) => o.status === "draft")) setFilter("draft");
    }
    load();
  }, []);

  if (!offers) return <CenterPageSkeleton />;

  const visible = offers.filter((o) => o.status === filter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">Recruter des formateurs</h1>
          <p className="text-muted-foreground text-sm">
            Publiez une offre : les candidats WeSafe postulent et celui que vous retenez rejoint vos formateurs.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/centre/recrutement/nouvelle">
            <Plus className="mr-1.5 size-4" aria-hidden="true" />
            Nouvelle offre
          </Link>
        </Button>
      </div>

      {!canRecruit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          <span>
            La publication d&apos;offres est réservée à l&apos;offre Premium. Vous pouvez préparer vos brouillons.
          </span>
          <Button size="sm" variant="outline" asChild>
            <Link href="/dashboard/abonnement-centre">Voir les offres</Link>
          </Button>
        </div>
      )}

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          {FILTERS.map((f) => (
            <TabsTrigger key={f.key} value={f.key}>
              {f.label} ({offers.filter((o) => o.status === f.key).length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <Briefcase className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">Aucune offre dans cette liste</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((o) => {
            const pending = (o.trainer_job_applications ?? []).filter((a) => a.status === "applied").length;
            return (
              <li key={o.id}>
                <Link
                  href={`/dashboard/centre/recrutement/${o.id}`}
                  className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{o.title}</p>
                    <p className="truncate text-muted-foreground text-sm">
                      {[
                        contractLabel(o.contract_type),
                        o.location_type === "remote" ? "À distance" : o.city || locationLabel(o.location_type),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      {" · "}
                      {pending
                        ? `${pending} candidature${pending > 1 ? "s" : ""} à examiner`
                        : "Aucune candidature en attente"}
                    </p>
                  </div>
                  <StatusBadge map={JOB_OFFER_STATUS} status={o.status} />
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
