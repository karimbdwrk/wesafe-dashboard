"use client";

import { useCallback, useEffect, useState } from "react";

import { Building2, Eye, FileText, IdCard, Mail, Presentation } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DOCUMENT_STATUS as CANDIDATE_DOC_STATUS, documentStatus } from "@/lib/candidate/candidate";
import {
  becomeTrainer,
  fetchMyTrainerSpace,
  leaveTrainingCenter,
  respondTrainerInvitation,
  SHARED_TRAINER_DOC_TYPES,
  trainerSpecialties,
} from "@/lib/candidate/trainer";
import { supabase } from "@/lib/supabase/supabaseClient";
import { TRAINER_APPLICATION_STATUS, toastError, toneClass, trainerRequirements } from "@/lib/training/catalog";
import { documentLabel, formatDate, isPast, openTrainingDocument } from "@/lib/training/training";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusPill,
} from "../../_components/space-ui";
import { AppOnlyNote } from "../_components/app-only-note";

const badges = (map) =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, className: toneClass(v.tone) }]));

/** Statut d'une spécialité ou d'un justificatif formateur. */
const TRAINER_STATUS = badges({
  verified: { tone: "success", label: "Vérifiée" },
  pending: { tone: "warning", label: "En vérification" },
  rejected: { tone: "danger", label: "Refusée" },
  expired: { tone: "muted", label: "À renouveler" },
  missing: { tone: "muted", label: "À envoyer" },
});

const docState = (doc) => {
  if (!doc) return "missing";
  if (doc.status === "verified" && isPast(doc.expires_at)) return "expired";
  return TRAINER_STATUS[doc.status] ? doc.status : "pending";
};

/** Justificatif le plus récent d'un type pour une spécialité (ou commun). */
const latestDoc = (docs, type, leader) =>
  docs
    .filter(
      (d) =>
        d.doc_type === type &&
        (SHARED_TRAINER_DOC_TYPES.includes(type) ? !d.category_code : d.category_code === leader),
    )
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];

export default function TrainerSpacePage() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setState({ userId: user.id, ...(await fetchMyTrainerSpace(user.id, user.email)) });
    } catch (e) {
      console.error("[candidat] espace formateur :", e);
      toast.error("Impossible de charger votre espace formateur.");
      setState({ error: true });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return <PageSkeleton />;
  if (state.error)
    return <EmptyState icon={Presentation} title="Espace indisponible" description="Réessayez dans un instant." />;

  const { userId, trainer, invitations, profile, categories, groups, applications } = state;

  async function run(key, action, success) {
    setBusy(key);
    try {
      await action();
      if (success) toast.success(success);
      await load();
    } catch (e) {
      console.warn("[candidat] espace formateur :", e);
      toastError(e, "L'opération a échoué. Réessayez.");
    } finally {
      setBusy(null);
    }
  }

  const invitationsSection = invitations.length > 0 && (
    <section className="flex flex-col gap-3">
      <SectionTitle>Invitations</SectionTitle>
      <ListGroup>
        {invitations.map((inv) => (
          <ListRow
            key={inv.id}
            icon={Mail}
            title={inv.training_centers?.name ?? "Centre de formation"}
            subtitle={[
              inv.training_centers?.city,
              inv.message && `« ${inv.message} »`,
              `Valable jusqu'au ${formatDate(inv.expires_at)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
            trailing={
              <span className="flex shrink-0 gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  disabled={busy === inv.id}
                  onClick={() => setConfirm({ kind: "decline", invitation: inv })}
                >
                  Refuser
                </Button>
                <Button
                  size="sm"
                  className="rounded-full"
                  disabled={busy === inv.id}
                  onClick={() =>
                    run(
                      inv.id,
                      () => respondTrainerInvitation(inv.id, true),
                      `Vous avez rejoint ${inv.training_centers?.name ?? "le centre"}.`,
                    )
                  }
                >
                  Accepter
                </Button>
              </span>
            }
          />
        ))}
      </ListGroup>
      {!trainer && (
        <p className="text-muted-foreground text-sm">Accepter une invitation crée votre espace formateur.</p>
      )}
    </section>
  );

  const dialog = (
    <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {confirm?.kind === "decline"
              ? "Refuser l'invitation ?"
              : `Quitter ${confirm?.link?.training_centers?.name ?? "ce centre"} ?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {confirm?.kind === "decline"
              ? `${confirm?.invitation?.training_centers?.name ?? "Le centre"} devra vous inviter à nouveau.`
              : "Vous ne pourrez plus être assigné à ses formations. Le centre pourra vous inviter à nouveau."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={() => {
              const c = confirm;
              setConfirm(null);
              if (c.kind === "decline")
                run(c.invitation.id, () => respondTrainerInvitation(c.invitation.id, false), "Invitation refusée.");
              else
                run(
                  c.link.center_id,
                  () => leaveTrainingCenter(userId, c.link.center_id),
                  "Vous avez quitté ce centre.",
                );
            }}
          >
            {confirm?.kind === "decline" ? "Refuser" : "Quitter"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (!trainer)
    return (
      <div className="flex flex-col gap-8">
        <PageHeader
          title="Espace formateur"
          description="Vous formez aussi ? Faites vérifier vos spécialités et rejoignez des centres de formation, sans quitter votre profil candidat."
        />
        {invitationsSection}
        <EmptyState
          icon={Presentation}
          title="Je suis aussi formateur"
          description="Créez votre espace formateur : vous ajouterez ensuite vos spécialités (SSIAP, SST, APS…) et leurs justificatifs depuis l'app."
          action={
            <Button
              size="sm"
              className="rounded-full"
              disabled={busy === "become"}
              onClick={() => run("become", () => becomeTrainer(userId), "Votre espace formateur est créé.")}
            >
              Créer mon espace formateur
            </Button>
          }
        />
        {dialog}
      </div>
    );

  const docs = trainer.trainer_documents ?? [];
  const specialties = trainerSpecialties(trainer.trainer_category_status ?? [], categories, groups);
  const centers = (trainer.center_trainers ?? []).filter((l) => l.status === "active");
  const sharedDocs = SHARED_TRAINER_DOC_TYPES.map((type) => ({ type, doc: latestDoc(docs, type) })).filter(({ type }) =>
    specialties.some((s) => trainerRequirements(s.category).includes(type)),
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Espace formateur"
        description="Suivez la vérification de vos spécialités, vos centres et vos candidatures aux offres de formateur."
      />

      {invitationsSection}

      <section className="flex flex-col gap-3">
        <SectionTitle>Identité</SectionTitle>
        <ListGroup>
          <ListRow
            icon={IdCard}
            title="Pièce d'identité"
            subtitle="La même que votre profil candidat : rien à renvoyer."
            trailing={
              <StatusPill map={CANDIDATE_DOC_STATUS} status={documentStatus(profile?.id_verification_status)} />
            }
          />
        </ListGroup>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Spécialités</SectionTitle>
        {specialties.length === 0 ? (
          <ListGroup>
            <ListRow
              icon={Presentation}
              title="Aucune spécialité"
              subtitle="Ajoutez une spécialité et ses justificatifs depuis l'app."
            />
          </ListGroup>
        ) : (
          specialties.map((s) => {
            const required = trainerRequirements(s.category).filter((t) => !SHARED_TRAINER_DOC_TYPES.includes(t));
            const status = s.status === "verified" && isPast(s.expires_at) ? "expired" : s.status;
            return (
              <div key={s.code} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-sm">{s.label}</p>
                  <StatusPill map={TRAINER_STATUS} status={TRAINER_STATUS[status] ? status : "pending"} />
                  {s.expires_at && (
                    <span className="text-muted-foreground text-xs">Jusqu'au {formatDate(s.expires_at)}</span>
                  )}
                </div>
                {s.status === "rejected" && s.rejection_reason && (
                  <p className="text-destructive text-sm">{s.rejection_reason}</p>
                )}
                <ListGroup>
                  {required.length === 0 ? (
                    <ListRow icon={FileText} title="Justificatifs communs uniquement" />
                  ) : (
                    required.map((type) => {
                      const doc = latestDoc(docs, type, s.code);
                      return <DocRow key={type} type={type} doc={doc} />;
                    })
                  )}
                </ListGroup>
              </div>
            );
          })
        )}
      </section>

      {sharedDocs.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Justificatifs communs à toutes les spécialités</SectionTitle>
          <ListGroup>
            {sharedDocs.map(({ type, doc }) => (
              <DocRow key={type} type={type} doc={doc} />
            ))}
          </ListGroup>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle>Mes centres</SectionTitle>
        <ListGroup>
          {centers.length === 0 ? (
            <ListRow
              icon={Building2}
              title="Aucun centre pour le moment"
              subtitle="Un centre peut vous inviter, ou vous recruter via une offre de formateur."
            />
          ) : (
            centers.map((l) => (
              <ListRow
                key={l.center_id}
                icon={Building2}
                title={l.training_centers?.name ?? "Centre de formation"}
                subtitle={[l.training_centers?.city, l.started_at && `Depuis le ${formatDate(l.started_at)}`]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  <Button
                    size="sm"
                    variant="ghost"
                    className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={busy === l.center_id}
                    onClick={() => setConfirm({ kind: "leave", link: l })}
                  >
                    Quitter
                  </Button>
                }
              />
            ))
          )}
        </ListGroup>
      </section>

      {applications.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Mes candidatures aux offres de formateur</SectionTitle>
          <ListGroup>
            {applications.map((a) => (
              <ListRow
                key={a.id}
                icon={Presentation}
                title={a.trainer_job_offers?.title ?? "Offre de formateur"}
                subtitle={[
                  a.trainer_job_offers?.training_centers?.name,
                  a.trainer_job_offers?.city,
                  `Envoyée le ${formatDate(a.created_at)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={<StatusPill map={TRAINER_APPLICATION_STATUS} status={a.status} />}
              />
            ))}
          </ListGroup>
        </section>
      )}

      <AppOnlyNote title="Ajouter une spécialité ou un justificatif">
        Les justificatifs se photographient avec l'app WeSafe : Compte &gt; Espace formateur. Les offres de formateur
        des centres se consultent aussi dans l'app.
      </AppOnlyNote>

      {dialog}
    </div>
  );
}

function DocRow({ type, doc }) {
  const state = docState(doc);
  return (
    <ListRow
      icon={FileText}
      iconTone={state === "verified" ? undefined : "bg-muted text-muted-foreground"}
      title={documentLabel(type)}
      subtitle={
        [
          doc?.expires_at &&
            (isPast(doc.expires_at)
              ? `Expiré le ${formatDate(doc.expires_at)}`
              : `Expire le ${formatDate(doc.expires_at)}`),
          doc?.status === "rejected" && doc.rejection_reason,
        ]
          .filter(Boolean)
          .join(" · ") || null
      }
      trailing={
        <span className="flex items-center gap-1">
          {doc?.file_path && (
            <Button
              size="sm"
              variant="ghost"
              className="shrink-0 rounded-full"
              onClick={() => openTrainingDocument(doc.file_path)}
              aria-label={`Voir ${documentLabel(type)}`}
            >
              <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
              Voir
            </Button>
          )}
          <StatusPill map={TRAINER_STATUS} status={state} />
        </span>
      }
    />
  );
}
