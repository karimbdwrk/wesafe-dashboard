"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

import {
  ArrowLeft,
  Building2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileSignature,
  Lock,
  MapPin,
  MessagesSquare,
  PenLine,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  CONTRACT_SIGN_STATUS,
  contractSignStatus,
  countUnreadMessages,
  currentCandidateId,
  fetchMyApplication,
} from "@/lib/candidate/candidate";
import { canMessageCandidates } from "@/lib/company-plans";
import { formatDate } from "@/lib/training/training";

import { MessagingSheet } from "../../../_components/chat/application-chat";
import { EmptyState, PageSkeleton, StatusPill } from "../../../_components/space-ui";
import { CompanyLogo, StepTimeline } from "../_components/application-ui";

/** Explication de l'étape en cours, vue du candidat (messages de l'app). */
const STEP_TEXT = {
  applied: "Votre candidature est en cours d'examen. Le recruteur reviendra vers vous prochainement.",
  selected: "Votre profil a été retenu. Le recruteur va vous contacter pour la suite.",
  contract_sent: "Un contrat vous attend : relisez-le, puis signez-le avec le code reçu par email.",
  contract_signed_candidate: "Vous avez signé le contrat. Le recruteur doit maintenant le signer.",
  contract_signed_pro: "Les deux parties ont signé le contrat : la mission est confirmée. Bonne mission !",
  confirmed: "Le recruteur a validé votre participation. Bonne mission !",
  rejected: "Le recruteur n'a pas retenu votre candidature pour ce poste. D'autres offres vous attendent.",
};

function Card({ title, children, className }) {
  return (
    <section className={`rounded-2xl border border-border/60 bg-card p-5 shadow-xs ${className ?? ""}`}>
      {title && <h2 className="mb-4 font-semibold tracking-[-0.01em]">{title}</h2>}
      {children}
    </section>
  );
}

export default function CandidateApplicationPage() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const [state, setState] = useState(null);
  // ?chat=1 (notification d'un message) : la conversation s'ouvre directement
  const [chatOpen, setChatOpen] = useState(searchParams.get("chat") === "1");

  const load = useCallback(async () => {
    try {
      const me = await currentCandidateId();
      const application = await fetchMyApplication(me, id);
      setState({ me, application, unread: application ? await countUnreadMessages(me, id) : 0 });
    } catch (e) {
      console.error("[candidat] candidature :", e);
      toast.error("Impossible de charger cette candidature.");
      setState({ application: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return <PageSkeleton />;
  const { me, application: a, unread } = state;

  if (!a)
    return (
      <EmptyState
        icon={ClipboardList}
        title="Candidature introuvable"
        description="Elle a peut-être été supprimée, ou appartient à un autre compte."
        action={
          <Button asChild size="sm" className="rounded-full">
            <Link href="/dashboard/candidat/candidatures">Mes candidatures</Link>
          </Button>
        }
      />
    );

  const status = a.current_status ?? "applied";
  const rejected = status === "rejected";
  const contracts = [...(a.contracts ?? [])].sort(
    (x, y) => new Date(y.generated_at ?? 0) - new Date(x.generated_at ?? 0),
  );
  const toSign = status === "contract_sent" ? contracts.find((c) => !c.isSigned) : null;
  const companyHasMessaging = canMessageCandidates(a.companies?.subscription_status);
  const canMessage = status !== "applied" && companyHasMessaging;
  const jobOnline = a.jobs?.id && a.jobs.status !== "archived";
  // Pourquoi la messagerie est fermée, le cas échéant
  const lockedReason = canMessage
    ? null
    : !companyHasMessaging
      ? "Ce recruteur n'a pas la messagerie : il vous contactera par téléphone ou par email."
      : "La messagerie s'ouvre dès que le recruteur sélectionne votre profil.";

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/dashboard/candidat/candidatures"
        className="inline-flex w-fit items-center gap-1.5 rounded-full text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Mes candidatures
      </Link>

      <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-xs">
        <div
          className={`absolute inset-x-0 top-0 h-28 bg-gradient-to-b to-transparent ${
            rejected ? "from-red-500/10" : status === "contract_sent" ? "from-amber-500/15" : "from-primary/15"
          }`}
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:p-6">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <CompanyLogo company={a.companies} className="size-14 rounded-2xl" />
            <div className="min-w-0">
              <p className="truncate text-muted-foreground text-sm">{a.companies?.name ?? "Recruteur"}</p>
              <h1 className="font-semibold text-2xl leading-tight tracking-[-0.02em]">
                {a.jobs?.title ?? "Offre supprimée"}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusPill map={APPLICATION_STATUS} status={status} />
                {a.jobs?.isLastMinute && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-medium text-amber-700 text-xs dark:text-amber-300">
                    <Zap className="size-3" aria-hidden="true" />
                    Last Minute
                  </span>
                )}
                <span className="text-muted-foreground text-xs">
                  {[a.jobs?.contract_type, `Postulé le ${formatDate(a.created_at)}`].filter(Boolean).join(" · ")}
                </span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {jobOnline && (
              <Button asChild variant="outline" className="rounded-full">
                <Link href={`/jobs/${a.jobs.id}`}>Voir l'offre</Link>
              </Button>
            )}
            {canMessage && (
              <Button className="rounded-full" onClick={() => setChatOpen(true)}>
                <MessagesSquare className="mr-1.5 size-4" aria-hidden="true" />
                Écrire au recruteur
                {unread > 0 && (
                  <span className="ml-1.5 rounded-full bg-primary-foreground/20 px-1.5 text-xs tabular-nums">
                    {unread}
                  </span>
                )}
              </Button>
            )}
          </div>
        </div>
      </header>

      {toSign && (
        <section className="flex flex-col gap-4 rounded-2xl bg-amber-500/10 p-5 ring-1 ring-amber-500/25 ring-inset sm:flex-row sm:items-center">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <PenLine className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold tracking-[-0.01em]">Votre contrat est prêt</h2>
            <p className="mt-0.5 text-muted-foreground text-sm">
              Relisez-le, puis signez-le avec le code à 6 chiffres reçu par email.
            </p>
          </div>
          <Button asChild className="shrink-0 rounded-full">
            <Link href={`/contracts/${toSign.id}`}>Relire et signer</Link>
          </Button>
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Où en est votre candidature">
            <StepTimeline
              status={status}
              hasContract={contracts.length > 0}
              events={a.application_status_events ?? []}
              createdAt={a.created_at}
              explanation={STEP_TEXT[status]}
            />
            {rejected && (
              <div className="mt-5 flex flex-wrap gap-2 border-border/60 border-t pt-4">
                <Button asChild size="sm" className="rounded-full">
                  <Link href="/dashboard/candidat/offres">Offres pour vous</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link href="/jobs">Toutes les offres</Link>
                </Button>
              </div>
            )}
          </Card>

          {contracts.length > 0 && (
            <Card title={contracts.length > 1 ? "Contrats" : "Contrat"}>
              <ul className="-mx-2 -my-1 flex flex-col">
                {contracts.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/contracts/${c.id}`}
                      className="flex items-center gap-3 rounded-xl px-2 py-2.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                        <FileSignature className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-sm">Contrat de travail</span>
                        {c.generated_at && (
                          <span className="block text-muted-foreground text-xs">
                            Établi le {formatDate(c.generated_at)}
                          </span>
                        )}
                      </span>
                      <StatusPill map={CONTRACT_SIGN_STATUS} status={contractSignStatus(c)} />
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Card title="Messagerie">
            {canMessage ? (
              <div className="flex flex-col gap-3">
                <p className="text-muted-foreground text-sm">
                  {unread > 0
                    ? `${unread} message${unread > 1 ? "s" : ""} non lu${unread > 1 ? "s" : ""} du recruteur.`
                    : "Posez vos questions au recruteur : il reçoit une notification."}
                </p>
                <Button
                  variant={unread > 0 ? "default" : "outline"}
                  className="rounded-full"
                  onClick={() => setChatOpen(true)}
                >
                  <MessagesSquare className="mr-1.5 size-4" aria-hidden="true" />
                  {unread > 0 ? "Lire les messages" : "Ouvrir la conversation"}
                </Button>
              </div>
            ) : (
              <p className="flex gap-2.5 text-muted-foreground text-sm">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {lockedReason}
              </p>
            )}
          </Card>

          {a.companies && (
            <Card title="Recruteur">
              <ul className="-mx-2 -my-1 flex flex-col">
                <li>
                  <Link
                    href={`/entreprises/${a.companies.id}`}
                    className="flex items-center gap-3 rounded-xl px-2 py-2.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CompanyLogo company={a.companies} className="size-9 rounded-[10px]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-sm">{a.companies.name}</span>
                      <span className="block text-muted-foreground text-xs">Présentation et offres</span>
                    </span>
                    <ExternalLink className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                  </Link>
                </li>
                {a.jobs?.city && (
                  <li className="flex items-center gap-3 px-2 py-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
                      <MapPin className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-sm">{a.jobs.city}</span>
                      {a.jobs.postcode && (
                        <span className="block text-muted-foreground text-xs">{a.jobs.postcode}</span>
                      )}
                    </span>
                  </li>
                )}
                {!jobOnline && (
                  <li className="flex items-center gap-3 px-2 py-2.5 text-muted-foreground text-sm">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted">
                      <Building2 className="size-4" aria-hidden="true" />
                    </span>
                    L'offre n'est plus en ligne.
                  </li>
                )}
              </ul>
            </Card>
          )}
        </aside>
      </div>

      {canMessage && (
        <MessagingSheet
          open={chatOpen}
          onClose={() => {
            setChatOpen(false);
            load();
          }}
          application={a}
          meId={me}
          recipient={{ id: a.companies?.id, name: a.companies?.name, avatarUrl: a.companies?.logo_url }}
          emptyHint="Écrivez au recruteur : il recevra une notification."
        />
      )}
    </div>
  );
}
