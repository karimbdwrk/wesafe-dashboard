"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

import { Building2, ClipboardList, FileSignature, MapPin, MessagesSquare } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  APPLICATION_STEPS,
  CONTRACT_SIGN_STATUS,
  contractSignStatus,
  countUnreadMessages,
  currentCandidateId,
  fetchMyApplication,
} from "@/lib/candidate/candidate";
import { canMessageCandidates } from "@/lib/company-plans";
import { formatDate } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import { MessagingSheet } from "../../../_components/chat/application-chat";
import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusBanner,
  StatusPill,
} from "../../../_components/space-ui";

/** Explication de chaque étape, vue du candidat (libellés de l'app). */
const STEP_TEXT = {
  applied: "Votre candidature a été transmise au recruteur.",
  selected: "Le recruteur a retenu votre profil. Il peut vous écrire ou vous envoyer un contrat.",
  contract_sent: "Un contrat vous attend : relisez-le puis signez-le avec le code reçu par email.",
  contract_signed_candidate: "Vous avez signé le contrat. Le recruteur doit maintenant le signer.",
  contract_signed_pro: "Le contrat est signé par les deux parties.",
  confirmed: "Le contrat est signé par les deux parties.",
  rejected: "Le recruteur n'a pas retenu votre candidature pour ce poste.",
};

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
  const step = APPLICATION_STEPS.indexOf(status);
  const events = [...(a.application_status_events ?? [])].sort(
    (x, y) => new Date(y.created_at) - new Date(x.created_at),
  );
  const canMessage = status !== "applied" && canMessageCandidates(a.companies?.subscription_status);
  const contracts = [...(a.contracts ?? [])].sort(
    (x, y) => new Date(y.generated_at ?? 0) - new Date(x.generated_at ?? 0),
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/dashboard/candidat/candidatures", label: "Mes candidatures" }}
        title={a.jobs?.title ?? "Offre supprimée"}
        meta={<StatusPill map={APPLICATION_STATUS} status={status} />}
        description={[a.companies?.name, a.jobs?.city, `Postulé le ${formatDate(a.created_at)}`]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {a.jobs?.id && a.jobs.status !== "archived" && (
              <Button asChild variant="outline" className="rounded-full">
                <Link href={`/jobs/${a.jobs.id}`}>Voir l'offre</Link>
              </Button>
            )}
            {canMessage && (
              <Button className="rounded-full" onClick={() => setChatOpen(true)}>
                <MessagesSquare className="mr-1.5 size-4" aria-hidden="true" />
                Messagerie
                {unread > 0 && (
                  <span className="ml-1.5 rounded-full bg-primary-foreground/20 px-1.5 text-xs tabular-nums">
                    {unread}
                  </span>
                )}
              </Button>
            )}
          </>
        }
      />

      <section className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-5 shadow-xs">
        <p className="text-[0.9375rem] leading-relaxed">{STEP_TEXT[status] ?? STEP_TEXT.applied}</p>
        {status !== "rejected" && step >= 0 && (
          <ol className="flex gap-1.5" aria-label={`Étape ${step + 1} sur ${APPLICATION_STEPS.length}`}>
            {APPLICATION_STEPS.map((s, i) => (
              <li
                key={s}
                className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")}
                title={APPLICATION_STATUS[s]?.label}
              />
            ))}
          </ol>
        )}
      </section>

      {status === "contract_sent" && contracts[0] && !contracts[0].isSigned && (
        <StatusBanner
          banner={{
            tone: "warning",
            title: "Un contrat à signer",
            message: "Relisez-le, puis signez-le avec le code à 6 chiffres reçu par email.",
          }}
          action={
            <Button asChild size="sm" className="shrink-0 rounded-full">
              <Link href={`/contracts/${contracts[0].id}`}>Relire et signer</Link>
            </Button>
          }
        />
      )}

      {contracts.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Contrat</SectionTitle>
          <ListGroup>
            {contracts.map((c) => (
              <ListRow
                key={c.id}
                href={`/contracts/${c.id}`}
                icon={FileSignature}
                title="Contrat de travail"
                subtitle={c.generated_at ? `Établi le ${formatDate(c.generated_at)}` : null}
                trailing={<StatusPill map={CONTRACT_SIGN_STATUS} status={contractSignStatus(c)} />}
              />
            ))}
          </ListGroup>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle>Historique</SectionTitle>
        <ListGroup>
          {events.length === 0 ? (
            <ListRow icon={ClipboardList} title="Candidature envoyée" subtitle={formatDate(a.created_at)} />
          ) : (
            events.map((e) => (
              <ListRow
                key={e.id}
                icon={ClipboardList}
                iconTone="bg-muted text-muted-foreground"
                title={APPLICATION_STATUS[e.status]?.label ?? e.status}
                subtitle={formatDate(e.created_at)}
              />
            ))
          )}
        </ListGroup>
      </section>

      {a.companies && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Recruteur</SectionTitle>
          <ListGroup>
            <ListRow
              href={`/entreprises/${a.companies.id}`}
              icon={Building2}
              title={a.companies.name}
              subtitle="Présentation et offres de l'entreprise"
            />
            {a.jobs?.city && (
              <ListRow
                icon={MapPin}
                iconTone="bg-muted text-muted-foreground"
                title={a.jobs.city}
                subtitle={a.jobs.postcode}
              />
            )}
          </ListGroup>
        </section>
      )}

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
