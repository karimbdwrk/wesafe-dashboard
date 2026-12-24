"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ClipboardList, FileSignature, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  APPLICATION_STEPS,
  applicationNeedsAction,
  CONTRACT_SIGN_STATUS,
  contractSignStatus,
  currentCandidateId,
  fetchMyApplications,
  isApplicationOpen,
} from "@/lib/candidate/candidate";
import { formatDate } from "@/lib/training/training";
import { cn } from "@/lib/utils";

import {
  EmptyState,
  ListGroup,
  ListRow,
  PageHeader,
  PageSkeleton,
  Segmented,
  StatusBanner,
  StatusPill,
} from "../../_components/space-ui";

const FILTERS = [
  { key: "open", label: "En cours" },
  { key: "done", label: "Terminées" },
  { key: "all", label: "Toutes" },
];

/** Progression dans le cycle : 5 segments, colorés jusqu'à l'étape en cours. */
function StepBar({ status }) {
  const step = APPLICATION_STEPS.indexOf(status ?? "applied");
  if (step < 0) return null;
  return (
    <span className="mt-2 flex w-24 gap-[3px]" aria-hidden="true">
      {APPLICATION_STEPS.map((s, i) => (
        <span key={s} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />
      ))}
    </span>
  );
}

export default function CandidateApplicationsPage() {
  const [applications, setApplications] = useState(null);
  const [filter, setFilter] = useState("open");

  useEffect(() => {
    (async () => {
      try {
        setApplications(await fetchMyApplications(await currentCandidateId()));
      } catch (e) {
        console.error("[candidat] candidatures :", e);
        setApplications([]);
      }
    })();
  }, []);

  if (!applications) return <PageSkeleton />;

  const open = applications.filter((a) => isApplicationOpen(a.current_status));
  const done = applications.filter((a) => !isApplicationOpen(a.current_status));
  const list = filter === "open" ? open : filter === "done" ? done : applications;
  const toSign = applications.filter((a) => applicationNeedsAction(a.current_status)).length;
  const contracts = applications
    .flatMap((a) => (a.contracts ?? []).map((c) => ({ ...c, application: a })))
    .sort((x, y) => new Date(y.generated_at ?? 0) - new Date(x.generated_at ?? 0));
  // Premier contrat à signer (candidature au statut « Contrat à signer », contrat pas encore signé)
  const nextToSign = contracts.find((c) => applicationNeedsAction(c.application.current_status) && !c.isSigned);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mes candidatures"
        description="Le statut se met à jour dès que le recruteur avance sur votre candidature."
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/jobs">
              <Search className="mr-1.5 size-4" aria-hidden="true" />
              Voir les offres
            </Link>
          </Button>
        }
      />

      {toSign > 0 && (
        <StatusBanner
          banner={{
            tone: "warning",
            title: toSign > 1 ? `${toSign} contrats à signer` : "Un contrat à signer",
            message: "Relisez le contrat, puis signez-le avec le code à 6 chiffres reçu par email.",
          }}
          action={
            nextToSign && (
              <Button asChild size="sm" className="shrink-0 rounded-full">
                <Link href={`/contracts/${nextToSign.id}`}>Relire et signer</Link>
              </Button>
            )
          }
        />
      )}

      {contracts.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="contracts-title">
          <h2 id="contracts-title" className="font-semibold text-lg tracking-[-0.01em]">
            Mes contrats
          </h2>
          <ListGroup>
            {contracts.map((c) => (
              <ListRow
                key={c.id}
                href={`/contracts/${c.id}`}
                icon={FileSignature}
                title={c.application.jobs?.title ?? "Contrat de travail"}
                subtitle={[c.application.companies?.name, c.generated_at && `Établi le ${formatDate(c.generated_at)}`]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={<StatusPill map={CONTRACT_SIGN_STATUS} status={contractSignStatus(c)} />}
              />
            ))}
          </ListGroup>
        </section>
      )}

      {applications.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Aucune candidature pour l'instant"
          description="Trouvez une offre qui vous correspond, puis postulez depuis sa page, ici ou dans l'app WeSafe."
          action={
            <Button asChild size="sm" className="rounded-full">
              <Link href="/jobs">Voir les offres</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Segmented
            label="Filtrer les candidatures"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({
              ...f,
              count: f.key === "open" ? open.length : f.key === "done" ? done.length : applications.length,
            }))}
          />
          {list.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={filter === "open" ? "Aucune candidature en cours" : "Aucune candidature terminée"}
            />
          ) : (
            <ListGroup>
              {list.map((a) => (
                <ListRow
                  key={a.id}
                  href={`/dashboard/candidat/candidatures/${a.id}`}
                  icon={ClipboardList}
                  title={a.jobs?.title ?? "Offre supprimée"}
                  subtitle={[
                    a.companies?.name,
                    a.jobs?.city,
                    a.jobs?.contract_type,
                    `Postulé le ${formatDate(a.created_at)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={<StatusPill map={APPLICATION_STATUS} status={a.current_status ?? "applied"} />}
                >
                  {a.current_status !== "rejected" && <StepBar status={a.current_status} />}
                </ListRow>
              ))}
            </ListGroup>
          )}
        </>
      )}
    </div>
  );
}
