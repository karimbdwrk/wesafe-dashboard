"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { Inbox, Mail, MoreHorizontal, Pencil, Phone, Sparkles } from "lucide-react";
import { toast } from "sonner";

import {
  EmptyState,
  InitialsAvatar,
  ListGroup,
  PageHeader,
  PageSkeleton,
  Pill,
  SectionTitle,
  StatusPill,
  Surface,
} from "@/app/(main)/dashboard/_components/space-ui";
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
  const [quota, setQuota] = useState(null);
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
    const row = Array.isArray(usage) ? usage[0] : usage;
    setQuota(
      row?.max_trainer_offers != null ? { used: row.trainer_offers_30d ?? 0, max: row.max_trainer_offers } : null,
    );
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  if (!offer) return <PageSkeleton />;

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

  // Republier une offre publiée dans les 30 derniers jours ne consomme pas de place
  const publishedRecently =
    !!offer.published_at && Date.now() - new Date(offer.published_at).getTime() < 30 * 24 * 3600 * 1000;
  const quotaReached = !!quota && quota.used >= quota.max && !publishedRecently;
  const canPublish = centerVerified && !quotaReached;

  const toReview = applicants.filter((a) => a.status === "applied").length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/dashboard/centre/recrutement", label: "Recruter des formateurs" }}
        title={offer.title}
        meta={<StatusPill map={JOB_OFFER_STATUS} status={offer.status} />}
        description={[
          contractLabel(offer.contract_type),
          offer.pay,
          offer.location_type === "remote"
            ? "À distance"
            : [locationLabel(offer.location_type), offer.city].filter(Boolean).join(" · "),
          offer.start_date && `dès le ${formatDate(offer.start_date)}`,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <Button variant="outline" size="sm" className="rounded-full" asChild>
              <Link href={`/dashboard/centre/recrutement/${id}/modifier`}>
                <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
                Modifier
              </Link>
            </Button>
            {offer.status !== "published" && (
              <Button
                size="sm"
                className="rounded-full"
                disabled={busy || !canPublish}
                onClick={() => setStatus("published", "Offre publiée.")}
              >
                {offer.status === "draft" ? "Publier" : "Republier"}
              </Button>
            )}
            {offer.status === "published" && (
              <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={close}>
                Clôturer
              </Button>
            )}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8 rounded-full"
                  disabled={busy}
                  aria-label="Plus d'actions"
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {offer.status !== "draft" && (
                  <>
                    <DropdownMenuItem onSelect={() => setStatus("draft", "Offre repassée en brouillon.")}>
                      Repasser en brouillon
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem variant="destructive" onSelect={remove}>
                  Supprimer l&apos;offre
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {offer.status !== "published" && !canPublish && (
        <div className="flex items-start gap-3 rounded-2xl bg-primary/5 p-4 text-sm ring-1 ring-primary/15 ring-inset">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            {!centerVerified
              ? "Vous pourrez publier dès que votre centre sera vérifié."
              : `Vous avez publié ${quota?.max} offres sur les 30 derniers jours, le maximum de votre abonnement.`}
            {centerVerified && (
              <Link
                href="/dashboard/abonnement-centre"
                className="ml-2 font-medium text-primary underline-offset-4 hover:underline"
              >
                Voir les offres
              </Link>
            )}
          </p>
        </div>
      )}

      <Surface>
        {(offer.category_codes ?? []).length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {offer.category_codes.map((code) => (
              <span key={code} className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-xs">
                {labels[code] ?? code}
              </span>
            ))}
          </div>
        )}
        <div className="flex max-w-prose flex-col gap-3 text-sm leading-relaxed">
          {offer.description ? (
            <p className="whitespace-pre-line">{offer.description}</p>
          ) : (
            <p className="text-muted-foreground">Aucune description.</p>
          )}
          {offer.requirements && (
            <p className="whitespace-pre-line text-muted-foreground">
              <span className="font-medium text-foreground">Profil recherché : </span>
              {offer.requirements}
            </p>
          )}
        </div>
      </Surface>

      <section className="flex flex-col gap-3">
        <SectionTitle>
          Candidatures · {applicants.length}
          {toReview > 0 && (
            <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 text-xs dark:text-amber-300">
              {toReview} à examiner
            </span>
          )}
        </SectionTitle>
        {applicants.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Aucune candidature"
            description={
              offer.status === "published"
                ? "Les formateurs intéressés apparaîtront ici."
                : "Publiez l'offre pour recevoir des candidatures."
            }
          />
        ) : (
          <ListGroup>
            {applicants.map((app) => {
              const name = personName(app);
              return (
                <li key={app.application_id} className="flex gap-3.5 px-4 py-4">
                  <InitialsAvatar name={name} />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-[0.9375rem] tracking-[-0.005em]">{name}</p>
                        <p className="text-muted-foreground text-sm">Candidature du {formatDate(app.created_at)}</p>
                      </div>
                      <StatusPill map={TRAINER_APPLICATION_STATUS} status={app.status} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {app.verified_categories?.length ? (
                        app.verified_categories.map((code) => (
                          <Pill key={code} className={toneClass("success")}>
                            {labels[code] ?? code}
                          </Pill>
                        ))
                      ) : (
                        <span className="text-muted-foreground text-xs">Aucune spécialité encore vérifiée</span>
                      )}
                    </div>
                    {app.message && (
                      <p className="w-fit max-w-prose rounded-2xl rounded-tl-md bg-muted px-3.5 py-2.5 text-sm leading-relaxed">
                        {app.message}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-4 text-muted-foreground text-sm">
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
                          <Button
                            variant="ghost"
                            size="sm"
                            className="rounded-full"
                            onClick={() => decide(app, "rejected")}
                          >
                            Refuser
                          </Button>
                          <Button size="sm" className="rounded-full" onClick={() => decide(app, "selected")}>
                            Retenir
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ListGroup>
        )}
      </section>
      {confirmDialog}
    </div>
  );
}
