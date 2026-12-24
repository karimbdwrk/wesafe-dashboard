"use client";

import { useCallback, useEffect, useState } from "react";

import { useParams } from "next/navigation";

import { Briefcase, Building2, CalendarDays, Globe, MapPin, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { currentCandidateId } from "@/lib/candidate/candidate";
import {
  applyToTrainerOffer,
  fetchTrainerOffer,
  isTrainerApplicationActive,
  TRAINER_APPLICATION_MESSAGE_MAX,
  trainerApplyErrorMessage,
  withdrawTrainerApplication,
} from "@/lib/candidate/trainer";
import { contractLabel, locationLabel, TRAINER_APPLICATION_STATUS } from "@/lib/training/catalog";
import { formatDate } from "@/lib/training/training";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  SectionTitle,
  StatusPill,
} from "../../../../_components/space-ui";
import { useConfirm } from "../../../../centre/_components/confirm-dialog";

/*
 * Offre de formateur d'un centre (miroir de wesafe-app/app/trainerjoboffer.jsx) :
 * conditions, missions, profil recherché ; candidature avec message
 * facultatif, retrait. Règles (formateur, offre ouverte, doublon) en base.
 */

const back = { href: "/dashboard/candidat/formateur/offres", label: "Offres de formateur" };

export default function TrainerOfferPage() {
  const { id } = useParams();
  const [state, setState] = useState(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    try {
      const me = await currentCandidateId();
      setState({ me, ...(await fetchTrainerOffer(me, id)) });
    } catch (e) {
      console.error("[formateur] offre :", e);
      setState({ error: true });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return <PageSkeleton />;
  if (state.error || !state.offer)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader back={back} title="Offre de formateur" />
        <EmptyState
          icon={Briefcase}
          title={state.error ? "Offre indisponible" : "Cette offre n'est plus disponible"}
          description={state.error ? "Vérifiez votre connexion puis rechargez la page." : undefined}
        />
      </div>
    );

  const { me, offer, application } = state;
  const center = offer.training_centers;
  const active = isTrainerApplicationActive(application);
  const canApply = offer.status === "published" && !active;

  async function apply() {
    if (sending) return;
    setSending(true);
    setApplyError("");
    try {
      await applyToTrainerOffer({ candidateId: me, offerId: offer.id, message });
      setApplyOpen(false);
      setMessage("");
      toast.success("Candidature envoyée", { description: "Le centre va étudier votre profil." });
      load();
    } catch (e) {
      console.error("[formateur] candidature :", e);
      setApplyError(trainerApplyErrorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function withdraw() {
    const ok = await confirm({
      title: "Retirer votre candidature ?",
      description: "Le centre sera prévenu.",
      confirmLabel: "Retirer",
      cancelLabel: "Garder",
      destructive: true,
    });
    if (!ok) return;
    try {
      await withdrawTrainerApplication(application.id);
      toast("Candidature retirée");
      load();
    } catch (e) {
      console.error("[formateur] retrait :", e);
      toast.error("Impossible de retirer la candidature.");
    }
  }

  const where =
    offer.location_type === "remote"
      ? locationLabel("remote")
      : [locationLabel(offer.location_type), offer.city].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={back}
        title={offer.title}
        description={[center?.name, center?.city].filter(Boolean).join(" · ") || "Centre de formation"}
        meta={application ? <StatusPill map={TRAINER_APPLICATION_STATUS} status={application.status} /> : null}
        actions={
          active ? (
            <Button variant="outline" className="rounded-full" onClick={withdraw}>
              Retirer ma candidature
            </Button>
          ) : canApply ? (
            <Button className="rounded-full" onClick={() => setApplyOpen(true)}>
              Postuler
            </Button>
          ) : null
        }
      />

      {offer.status !== "published" && (
        <p className="rounded-xl bg-muted px-4 py-3 text-muted-foreground text-sm">Cette offre est clôturée.</p>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle>Conditions</SectionTitle>
        <ListGroup>
          <ListRow icon={Briefcase} title="Contrat" subtitle={contractLabel(offer.contract_type) || "—"} />
          <ListRow icon={Wallet} title="Rémunération" subtitle={offer.pay || "À discuter"} />
          <ListRow
            icon={CalendarDays}
            title="Début"
            subtitle={offer.start_date ? formatDate(offer.start_date) : "Dès que possible"}
          />
          <ListRow icon={MapPin} title="Lieu" subtitle={where || "—"} />
        </ListGroup>
      </section>

      {offer.description && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Missions</SectionTitle>
          <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed">{offer.description}</p>
        </section>
      )}
      {offer.requirements && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Profil recherché</SectionTitle>
          <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed">{offer.requirements}</p>
        </section>
      )}

      {center && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Le centre</SectionTitle>
          <ListGroup>
            <ListRow icon={Building2} title={center.name} subtitle={center.city} />
            {center.website && (
              <ListRow
                icon={Globe}
                title="Site web"
                subtitle={center.website}
                trailing={
                  <Button asChild size="sm" variant="ghost" className="rounded-full">
                    <a
                      href={/^https?:\/\//.test(center.website) ? center.website : `https://${center.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ouvrir
                    </a>
                  </Button>
                }
              />
            )}
          </ListGroup>
        </section>
      )}

      <Dialog open={applyOpen} onOpenChange={(v) => !sending && setApplyOpen(v)}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Postuler</DialogTitle>
            <DialogDescription>{offer.title}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="trainer-apply-message">Votre message</Label>
            <Textarea
              id="trainer-apply-message"
              rows={5}
              maxLength={TRAINER_APPLICATION_MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              Expérience de formateur, spécialités, disponibilités. Le centre verra aussi vos nom, téléphone et email.
            </p>
          </div>
          {applyError && (
            <p role="alert" className="text-destructive text-sm">
              {applyError}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApplyOpen(false)} disabled={sending}>
              Annuler
            </Button>
            <Button onClick={apply} disabled={sending}>
              {sending ? "Envoi…" : "Envoyer ma candidature"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
