"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ArrowRight, BookOpen, Briefcase, ChevronRight, CreditCard, Inbox, Lock, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getCenterPlan } from "@/constants/centerPlans";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  CENTER_DOCUMENTS,
  centerBanner,
  countVerifiedCenterDocuments,
  fetchMyCenter,
  getCurrentCenterDocument,
  isCenterPathLocked,
  isCenterVerified,
} from "@/lib/training/center";
import { DOCUMENT_STATUS } from "@/lib/training/training";

import { StatusBadge } from "../formation/_components/training-ui";
import { CenterBanner, CenterPageSkeleton } from "./_components/center-ui";

const MISSING = { missing: { label: "À envoyer", className: "bg-primary/10 text-primary" } };

const ROW = "-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5";

/** Ligne d'activité : lien, ou ligne grisée avec cadenas tant que le centre n'est pas validé. */
function ActivityRow({ href, icon: Icon, title, subtitle, highlight, locked }) {
  const content = (
    <>
      <Icon
        className={`size-4 ${highlight && !locked ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}
        aria-hidden="true"
      />
      <span className="flex-1 text-sm">
        {title}
        <span className="block text-muted-foreground text-xs">
          {locked ? "Après la validation de votre centre" : subtitle}
        </span>
      </span>
      {locked ? (
        <Lock className="size-3.5 text-muted-foreground" aria-label="Verrouillé" />
      ) : (
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
      )}
    </>
  );

  if (locked) {
    return (
      <div className={`${ROW} cursor-not-allowed opacity-60`} aria-disabled="true">
        {content}
      </div>
    );
  }
  return (
    <Link href={href} className={`${ROW} hover:bg-muted/60`}>
      {content}
    </Link>
  );
}

/** Accueil d'un centre de formation : état du compte, documents, activité. */
export default function CenterHomePage() {
  const [center, setCenter] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [usage, setUsage] = useState(null);
  const [pendingBookings, setPendingBookings] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [{ center, documents }, { data: usageRows }, { count }] = await Promise.all([
        fetchMyCenter(),
        supabase.rpc("center_subscription_usage"),
        // La RLS limite aux réservations des sessions du centre
        supabase
          .from("training_bookings")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
      ]);
      setCenter(center);
      setDocuments(documents);
      setUsage(Array.isArray(usageRows) ? usageRows[0] : usageRows);
      setPendingBookings(count ?? 0);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) return <CenterPageSkeleton />;

  const banner = centerBanner(center, documents);
  const verified = countVerifiedCenterDocuments(documents);
  const plan = getCenterPlan(usage?.plan ?? center?.subscription_status);
  // Formations, formateurs, réservations, abonnement : ouverts une fois le centre validé
  const verifiedCenter = isCenterVerified(center);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="text-muted-foreground text-sm">Bonjour</p>
        <h1 className="font-bold text-2xl tracking-tight">{center?.name || "Mon centre"}</h1>
      </div>

      <CenterBanner
        banner={banner}
        action={
          banner.cta && (
            <Button asChild size="sm">
              <Link href="/dashboard/centre/documents">
                Ajouter mes documents
                <ArrowRight className="ml-1.5 size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Documents légaux */}
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Documents légaux</h2>
            <span className="text-muted-foreground text-sm tabular-nums">
              {verified}/{CENTER_DOCUMENTS.length} validés
            </span>
          </div>
          <ul className="flex flex-col divide-y">
            {CENTER_DOCUMENTS.map((def) => {
              const doc = getCurrentCenterDocument(documents, def.code);
              return (
                <li key={def.code}>
                  <Link
                    href={`/dashboard/centre/documents#${def.code}`}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/60"
                  >
                    <span className="text-sm">{def.label}</span>
                    <span className="flex items-center gap-2">
                      <StatusBadge map={{ ...DOCUMENT_STATUS, ...MISSING }} status={doc?.status ?? "missing"} />
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Abonnement et activité */}
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Votre activité</h2>
          <ActivityRow
            href="/dashboard/abonnement-centre"
            icon={CreditCard}
            title={`Offre ${plan.label}`}
            locked={isCenterPathLocked("/dashboard/abonnement-centre", verifiedCenter)}
            subtitle={
              usage &&
              `${usage.active_sessions}${usage.max_sessions != null ? `/${usage.max_sessions}` : ""} sessions actives · ${usage.active_trainers}${usage.max_trainers != null ? `/${usage.max_trainers}` : ""} formateurs`
            }
          />
          {[
            {
              href: "/dashboard/centre/reservations",
              icon: Inbox,
              title: "Réservations",
              subtitle: pendingBookings
                ? `${pendingBookings} demande${pendingBookings > 1 ? "s" : ""} à traiter`
                : "Aucune demande en attente",
              highlight: pendingBookings > 0,
            },
            {
              href: "/dashboard/centre/formations",
              icon: BookOpen,
              title: "Mes formations",
              subtitle: "Créez vos formations et programmez vos sessions",
            },
            {
              href: "/dashboard/centre/formateurs",
              icon: UserPlus,
              title: "Vos formateurs",
              subtitle: "Invitez vos formateurs et suivez leur vérification",
            },
            {
              href: "/dashboard/centre/recrutement",
              icon: Briefcase,
              title: "Recruter des formateurs",
              subtitle: usage?.can_recruit ? "Publiez une offre et recevez des candidatures" : "Avec l'offre Premium",
            },
          ].map((row) => (
            <ActivityRow key={row.href} {...row} locked={isCenterPathLocked(row.href, verifiedCenter)} />
          ))}
        </section>
      </div>
    </div>
  );
}
