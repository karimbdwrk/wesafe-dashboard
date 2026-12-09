"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { ArrowLeft, Mail, Pencil, Phone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/lib/supabase/supabaseClient";
import {
  contractLabel,
  fetchCategories,
  JOB_OFFER_STATUS,
  locationLabel,
  personName,
  TRAINER_APPLICATION_STATUS,
  toastError,
  toneClass,
} from "@/lib/training/catalog";
import { fetchMyCenter } from "@/lib/training/center";
import { formatDate } from "@/lib/training/training";

import { StatusBadge } from "../../../formation/_components/training-ui";
import { CenterPageSkeleton } from "../../_components/center-ui";
import { useConfirm } from "../../_components/confirm-dialog";

/** Fiche d'une offre de formateur : publication et candidatures. */
export default function CenterJobOfferPage() {
  const { id } = useParams();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [offer, setOffer] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [labels, setLabels] = useState({});
  const [centerVerified, setCenterVerified] = useState(false);
  const [canRecruit, setCanRecruit] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [offerRes, appsRes, cats, { center }, { data: usage }] = await Promise.all([
      supabase.from("trainer_job_offers").select("*").eq("id", id).single(),
      supabase.rpc("center_offer_applicants", { p_offer: id }),
      fetchCategories().catch(() => []),
      fetchMyCenter(),
      supabase.rpc("center_subscription_usage"),
    ]);
    if (offerRes.error) {
      toast.error("Offre introuvable.");
      router.replace("/dashboard/centre/recrutement");
      return;
    }
    setOffer(offerRes.data);
    setApplicants(appsRes.data ?? []);
    setLabels(Object.fromEntries(cats.map((c) => [c.code, c.label])));
    setCenterVerified(center?.status === "verified");
    setCanRecruit((Array.isArray(usage) ? usage[0] : usage)?.can_recruit ?? true);
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  if (!offer) return <CenterPageSkeleton />;

  async function setStatus(status, successMessage) {
    setBusy(true);
    const { error } = await supabase.from("trainer_job_offers").update({ status }).eq("id", id);
    setBusy(false);
    if (error) return toastError(error);
    toast.success(successMessage);
    load();
  }

  async function close() {
    const ok = await confirm({
      title: "Clôturer l'offre ?",
      description: "Elle ne sera plus visible et n'acceptera plus de candidatures.",
      confirmLabel: "Clôturer",
      destructive: true,
    });
    if (ok) setStatus("closed", "Offre clôturée.");
  }

  async function remove() {
    const ok = await confirm({
      title: "Supprimer l'offre ?",
      description: "L'offre et ses candidatures seront supprimées définitivement.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("trainer_job_offers").delete().eq("id", id);
    if (error) return toastError(error, "Impossible de supprimer l'offre.");
    toast.success("Offre supprimée.");
    router.push("/dashboard/centre/recrutement");
  }

  async function decide(app, status) {
    const name = [app.firstname, app.lastname].filter(Boolean).join(" ") || "ce candidat";
    const ok = await confirm(
      status === "selected"
        ? {
            title: `Retenir ${name} ?`,
            description:
              "Il rejoindra vos formateurs et sera prévenu. Il devra faire vérifier ses spécialités pour être assigné à vos formations.",
            confirmLabel: "Retenir",
          }
        : {
            title: `Refuser la candidature de ${name} ?`,
            description: "Le candidat sera prévenu.",
            confirmLabel: "Refuser",
            destructive: true,
          },
    );
    if (!ok) return;
    const { error } = await supabase.from("trainer_job_applications").update({ status }).eq("id", app.application_id);
    if (error) return toastError(error);
    toast.success(status === "selected" ? `${name} a rejoint vos formateurs.` : "Candidature refusée.");
    load();
  }

  const canPublish = centerVerified && canRecruit;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/dashboard/centre/recrutement"
        className="flex w-fit items-center gap-1 text-muted-foreground text-sm hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Recruter des formateurs
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-bold text-2xl tracking-tight">{offer.title}</h1>
          <p className="text-muted-foreground text-sm">
            {[
              contractLabel(offer.contract_type),
              offer.pay,
              offer.location_type === "remote"
                ? "À distance"
                : [locationLabel(offer.location_type), offer.city].filter(Boolean).join(" · "),
              offer.start_date && `dès le ${formatDate(offer.start_date)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge map={JOB_OFFER_STATUS} status={offer.status} />
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/centre/recrutement/${id}/modifier`}>
              <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
              Modifier
            </Link>
          </Button>
          {offer.status !== "published" && (
            <Button size="sm" disabled={busy || !canPublish} onClick={() => setStatus("published", "Offre publiée.")}>
              {offer.status === "draft" ? "Publier" : "Republier"}
            </Button>
          )}
          {offer.status === "published" && (
            <Button size="sm" variant="outline" disabled={busy} onClick={close}>
              Clôturer
            </Button>
          )}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={busy}>
                Plus
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {offer.status !== "draft" && (
                <DropdownMenuItem onSelect={() => setStatus("draft", "Offre repassée en brouillon.")}>
                  Repasser en brouillon
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={remove}>
                Supprimer l&apos;offre
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {offer.status !== "published" && !canPublish && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          {!centerVerified
            ? "Vous pourrez publier dès que votre centre sera vérifié."
            : "La publication d'offres de formateur est réservée à l'offre Premium."}
          {centerVerified && (
            <Link href="/dashboard/abonnement-centre" className="ml-2 text-primary underline-offset-4 hover:underline">
              Voir les offres
            </Link>
          )}
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap gap-1">
          {(offer.category_codes ?? []).map((code) => (
            <span key={code} className="rounded-md bg-muted px-2 py-0.5 text-xs">
              {labels[code] ?? code}
            </span>
          ))}
        </div>
        {offer.description && <p className="whitespace-pre-line text-sm">{offer.description}</p>}
        {offer.requirements && (
          <p className="whitespace-pre-line text-muted-foreground text-sm">
            <span className="font-medium text-foreground">Profil recherché : </span>
            {offer.requirements}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Candidatures ({applicants.length})</h2>
        {applicants.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {offer.status === "published"
              ? "Aucune candidature pour l'instant."
              : "Publiez l'offre pour recevoir des candidatures."}
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {applicants.map((app) => (
              <li key={app.application_id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-sm">{personName(app)}</p>
                    <p className="text-muted-foreground text-xs">Candidature du {formatDate(app.created_at)}</p>
                  </div>
                  <StatusBadge map={TRAINER_APPLICATION_STATUS} status={app.status} />
                </div>
                <div className="flex flex-wrap gap-1">
                  {app.verified_categories?.length ? (
                    app.verified_categories.map((code) => (
                      <span key={code} className={`rounded-md px-2 py-0.5 text-xs ${toneClass("success")}`}>
                        {labels[code] ?? code} vérifié
                      </span>
                    ))
                  ) : (
                    <span className="text-muted-foreground text-xs">Aucune spécialité encore vérifiée</span>
                  )}
                </div>
                {app.message && <p className="rounded-lg bg-muted/60 p-3 text-sm">« {app.message} »</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-3 text-muted-foreground text-sm">
                    {app.phone && (
                      <a href={`tel:${app.phone}`} className="flex items-center gap-1.5 hover:text-foreground">
                        <Phone className="size-3.5" aria-hidden="true" />
                        {app.phone}
                      </a>
                    )}
                    {app.email && (
                      <a href={`mailto:${app.email}`} className="flex items-center gap-1.5 hover:text-foreground">
                        <Mail className="size-3.5" aria-hidden="true" />
                        {app.email}
                      </a>
                    )}
                  </div>
                  {app.status === "applied" && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => decide(app, "rejected")}>
                        Refuser
                      </Button>
                      <Button size="sm" onClick={() => decide(app, "selected")}>
                        Retenir
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {confirmDialog}
    </div>
  );
}
