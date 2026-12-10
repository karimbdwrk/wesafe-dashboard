"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ArrowRight, BadgeCheck, BookOpen, Briefcase, ChevronRight, CreditCard, Inbox, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getCenterPlan } from "@/constants/centerPlans";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  CENTER_DOCUMENTS,
  centerBanner,
  countVerifiedCenterDocuments,
  fetchMyCenter,
  getCurrentCenterDocument,
} from "@/lib/training/center";
import { DOCUMENT_STATUS } from "@/lib/training/training";

import { StatusBadge } from "../formation/_components/training-ui";
import { CenterStats } from "./_components/center-stats";
import { CenterBanner, CenterPageSkeleton } from "./_components/center-ui";

// Bandeau « Centre vérifié » fermé par le centre (une fois par centre et par navigateur)
const verifiedBannerKey = (id) => `wesafe_center_verified_banner_dismissed:${id}`;

const MISSING = { missing: { label: "À envoyer", className: "bg-primary/10 text-primary" } };

/** Accueil d'un centre de formation : état du compte, documents, activité. */
export default function CenterHomePage() {
  const [center, setCenter] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [usage, setUsage] = useState(null);
  const [pendingBookings, setPendingBookings] = useState(0);
  const [loading, setLoading] = useState(true);
  // null = pas encore lu (évite un flash du bandeau)
  const [bannerDismissed, setBannerDismissed] = useState(null);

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

  useEffect(() => {
    if (!center?.id) return;
    try {
      setBannerDismissed(window.localStorage.getItem(verifiedBannerKey(center.id)) === "1");
    } catch {
      setBannerDismissed(false);
    }
  }, [center?.id]);

  const dismissVerifiedBanner = () => {
    setBannerDismissed(true);
    try {
      window.localStorage.setItem(verifiedBannerKey(center.id), "1");
    } catch {
      // stockage indisponible (navigation privée) : fermé pour cette visite seulement
    }
  };

  if (loading) return <CenterPageSkeleton />;

  const banner = centerBanner(center, documents);
  const verified = countVerifiedCenterDocuments(documents);
  const plan = getCenterPlan(usage?.plan ?? center?.subscription_status);
  // Activité (formations, réservations, formateurs) : centre validé uniquement
  const isVerified = center?.status === "verified";
  // Vérifié avec un dossier complet : badge à côté du nom, documents masqués,
  // bandeau « Centre vérifié » tant qu'il n'a pas été fermé
  const fullyVerified = isVerified && verified === CENTER_DOCUMENTS.length;
  const showBanner = !fullyVerified || bannerDismissed === false;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="text-muted-foreground text-sm">Bonjour</p>
        <h1 className="flex items-center gap-2 font-bold text-2xl tracking-tight">
          {center?.name || "Mon centre"}
          {fullyVerified && (
            <BadgeCheck className="size-6 shrink-0 text-primary" aria-label="Centre vérifié" role="img" />
          )}
        </h1>
      </div>

      {showBanner && (
        <CenterBanner
          banner={banner}
          onDismiss={fullyVerified ? dismissVerifiedBanner : undefined}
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
      )}

      <div className={`grid gap-4 ${fullyVerified ? "" : "lg:grid-cols-2"}`}>
        {/* Documents légaux : masqués une fois le centre vérifié et le dossier
            complet (ils restent dans le menu ; ils réapparaissent si un
            document est à renouveler) */}
        {!fullyVerified && (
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
        )}

        {/* Abonnement et activité */}
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Votre activité</h2>
          <Link
            href="/dashboard/abonnement-centre"
            className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/60"
          >
            <CreditCard className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="flex-1 text-sm">
              Offre {plan.label}
              {usage && (
                <span className="block text-muted-foreground text-xs">
                  {usage.active_sessions}
                  {usage.max_sessions != null ? `/${usage.max_sessions}` : ""} sessions actives ·{" "}
                  {usage.active_trainers}
                  {usage.max_trainers != null ? `/${usage.max_trainers}` : ""} formateurs
                </span>
              )}
            </span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </Link>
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
          ].map((row) => {
            const content = (
              <>
                <row.icon
                  className={`size-4 ${row.highlight && isVerified ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}
                  aria-hidden="true"
                />
                <span className="flex-1 text-sm">
                  {row.title}
                  <span className="block text-muted-foreground text-xs">{row.subtitle}</span>
                </span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </>
            );
            // Avant la validation : lignes visibles mais inactives (sauf l'abonnement)
            return isVerified ? (
              <Link
                key={row.href}
                href={row.href}
                className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/60"
              >
                {content}
              </Link>
            ) : (
              <div
                key={row.href}
                aria-disabled="true"
                className="-mx-2 flex cursor-not-allowed items-center gap-3 rounded-lg px-2 py-2.5 opacity-45"
              >
                {content}
              </div>
            );
          })}
          {!isVerified && (
            <p className="text-muted-foreground text-xs">
              Disponible dès que votre centre est validé par notre équipe.
            </p>
          )}
        </section>
      </div>

      {isVerified && <CenterStats centerId={center.id} plan={usage?.plan ?? center?.subscription_status} />}
    </div>
  );
}
