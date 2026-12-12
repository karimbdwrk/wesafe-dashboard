"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { Briefcase, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  Segmented,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase/supabaseClient";
import { contractLabel, currentUserId, JOB_OFFER_STATUS, locationLabel } from "@/lib/training/catalog";

const FILTERS = [
  { key: "published", label: "Publiées" },
  { key: "draft", label: "Brouillons" },
  { key: "closed", label: "Clôturées" },
];

/** Offres « Formateur … » du centre (quota de publications sur 30 jours glissants selon l'offre). */
export default function CenterJobOffersPage() {
  const [offers, setOffers] = useState(null);
  const [quota, setQuota] = useState(null);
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
      const row = Array.isArray(usage) ? usage[0] : usage;
      if (row?.max_trainer_offers != null) setQuota({ used: row.trainer_offers_30d ?? 0, max: row.max_trainer_offers });
      if (!list.some((o) => o.status === "published") && list.some((o) => o.status === "draft")) setFilter("draft");
    }
    load();
  }, []);

  if (!offers) return <PageSkeleton />;

  const visible = offers.filter((o) => o.status === filter);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Recruter des formateurs"
        description="Publiez une offre : les candidats WeSafe postulent, et celui que vous retenez rejoint vos formateurs."
        actions={
          <Button asChild className="rounded-full">
            <Link href="/dashboard/centre/recrutement/nouvelle">
              <Plus className="mr-1 size-4" aria-hidden="true" />
              Nouvelle offre
            </Link>
          </Button>
        }
      />

      {quota && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-primary/6 p-4 ring-1 ring-primary/20 ring-inset">
          <Sparkles className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm">
            {quota.used >= quota.max
              ? `Vous avez publié ${quota.max} offres sur les 30 derniers jours, le maximum de votre abonnement. Une place se libère 30 jours après chaque publication.`
              : `${quota.used} offre${quota.used > 1 ? "s" : ""} publiée${quota.used > 1 ? "s" : ""} sur ${quota.max} possibles sur 30 jours glissants.`}
          </p>
          <Button size="sm" variant="outline" asChild className="rounded-full">
            <Link href="/dashboard/abonnement-centre">Voir les offres</Link>
          </Button>
        </div>
      )}

      <Segmented
        label="Filtrer les offres"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f) => ({ ...f, count: offers.filter((o) => o.status === f.key).length }))}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Aucune offre dans cette liste"
          description={filter === "published" ? "Rédigez une offre pour trouver votre prochain formateur." : undefined}
        />
      ) : (
        <ListGroup>
          {visible.map((o) => {
            const pending = (o.trainer_job_applications ?? []).filter((a) => a.status === "applied").length;
            return (
              <ListRow
                key={o.id}
                href={`/dashboard/centre/recrutement/${o.id}`}
                icon={Briefcase}
                title={o.title}
                subtitle={[
                  contractLabel(o.contract_type),
                  o.location_type === "remote" ? "À distance" : o.city || locationLabel(o.location_type),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  <span className="flex shrink-0 items-center gap-2">
                    {pending > 0 && (
                      <span className="hidden rounded-full bg-amber-500/12 px-2.5 py-0.5 font-medium text-amber-700 text-xs sm:inline dark:text-amber-300">
                        {pending} à examiner
                      </span>
                    )}
                    <StatusPill map={JOB_OFFER_STATUS} status={o.status} />
                  </span>
                }
              />
            );
          })}
        </ListGroup>
      )}
    </div>
  );
}
