"use client";

import Link from "next/link";

import { Archive, CalendarX, Gauge, RotateCcw, Zap } from "lucide-react";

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
import { ht, ttcOf } from "@/lib/billing/format";
import { LAST_MINUTE } from "@/lib/billing/plans";
import { parisDate } from "@/lib/job-validity";
import { cn } from "@/lib/utils";

/*
 * Confirmation avant d'archiver ou de remettre en ligne une offre. Remettre en
 * ligne une offre archivée = nouvelle publication : 1 place du quota sur 30 jours
 * et, pour une Last Minute, 1 crédit (règles appliquées en base, migration
 * 20270209090000_job_republish_charges de l'app). La fenêtre annonce le coût et
 * bloque d'avance ce que la base refuserait (quota atteint, date de début passée).
 */

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Ligne de coût : icône, intitulé, détail, ton (neutre / à payer / bloquant). */
function CostRow({ icon: Icon, title, detail, tone = "neutral" }) {
  return (
    <li
      className={cn(
        "flex gap-3 rounded-xl px-3.5 py-3 text-sm",
        tone === "neutral" && "bg-muted/60",
        tone === "pay" && "bg-amber-500/10",
        tone === "block" && "bg-destructive/10",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "neutral" && "text-muted-foreground",
          tone === "pay" && "text-amber-600 dark:text-amber-400",
          tone === "block" && "text-destructive",
        )}
        aria-hidden="true"
      />
      <span className="min-w-0">
        <span className="block font-medium text-foreground">{title}</span>
        {detail && <span className="block text-muted-foreground">{detail}</span>}
      </span>
    </li>
  );
}

/**
 * @param {{ type: "archive" | "republish", job: object } | null} props.action
 * @param props.quota  quota de fetchJobQuota (limit = Infinity si illimité)
 * @param props.credits solde de crédits Last Minute
 */
export function JobStatusDialog({ action, onClose, quota, credits, busy, onConfirm, onPayLastMinute, onEditFirst }) {
  const job = action?.job;
  const isLM = !!job?.isLastMinute;
  const limited = quota && quota.limit !== Infinity;
  const quotaReached = limited && quota.used >= quota.limit;
  const startPassed = isLM && job?.start_date && job.start_date.slice(0, 10) < parisDate();
  const noCredit = isLM && credits <= 0;

  let content = null;
  if (action?.type === "archive") {
    content = {
      icon: Archive,
      title: "Archiver cette offre ?",
      description:
        "Elle n'apparaîtra plus aux candidats et ne recevra plus de candidatures. Les candidatures déjà reçues sont conservées.",
      rows: [
        <CostRow
          key="later"
          icon={RotateCcw}
          title="La remettre en ligne plus tard sera une nouvelle publication"
          detail={
            [limited && `1 offre de votre quota (${quota.limit} sur 30 jours)`, isLM && "1 crédit Last Minute"]
              .filter(Boolean)
              .join(" et ") || undefined
          }
        />,
        limited && (
          <CostRow
            key="slot"
            icon={Gauge}
            title="Archiver ne libère pas de place"
            detail={`Votre publication reste comptée 30 jours (${quota.used} / ${quota.limit} utilisées).`}
          />
        ),
      ],
      confirm: "Archiver",
      destructive: true,
    };
  } else if (action?.type === "republish") {
    const blockers = [];
    const rows = [];
    if (limited) {
      if (quotaReached) {
        blockers.push("quota");
        rows.push(
          <CostRow
            key="quota"
            icon={Gauge}
            tone="block"
            title={`Limite atteinte : ${plural(quota.limit, "offre")} sur 30 jours`}
            detail={
              quota.daysUntilSlot
                ? `Une place se libère dans ${plural(quota.daysUntilSlot, "jour")}, ou passez à une formule supérieure.`
                : "Passez à une formule supérieure pour publier davantage."
            }
          />,
        );
      } else {
        rows.push(
          <CostRow
            key="quota"
            icon={Gauge}
            title="1 offre de votre quota"
            detail={`${quota.used} / ${quota.limit} utilisées sur 30 jours → ${quota.used + 1} / ${quota.limit}`}
          />,
        );
      }
    }
    if (isLM) {
      if (startPassed) {
        blockers.push("date");
        rows.push(
          <CostRow
            key="date"
            icon={CalendarX}
            tone="block"
            title="La date de début est passée"
            detail="Modifiez les dates de l'offre : elle sera remise en ligne à l'enregistrement."
          />,
        );
      } else if (noCredit) {
        rows.push(
          <CostRow
            key="lm"
            icon={Zap}
            tone="pay"
            title="1 crédit Last Minute : aucun crédit disponible"
            detail={`Payez 1 crédit à ${ht(LAST_MINUTE.unitHT)} (${ttcOf(LAST_MINUTE.unitHT)}) : l'offre est remise en ligne dès le paiement reçu.`}
          />,
        );
      } else {
        rows.push(
          <CostRow
            key="lm"
            icon={Zap}
            title="1 crédit Last Minute"
            detail={`Solde : ${credits} → ${credits - 1}. Visible 7 jours en Last Minute, jusqu'à sa date de début.`}
          />,
        );
      }
    }
    if (!rows.length) {
      rows.push(
        <CostRow key="free" icon={RotateCcw} title="Publication illimitée avec votre formule" detail="Aucun coût." />,
      );
    }
    content = {
      icon: RotateCcw,
      title: "Remettre l'offre en ligne ?",
      description: "C'est une nouvelle publication : elle redevient visible et ouverte aux candidatures.",
      rows,
      blockers,
      confirm:
        noCredit && !startPassed ? `Payer et remettre en ligne · ${ht(LAST_MINUTE.unitHT)}` : "Remettre en ligne",
    };
  }

  const blockedByQuota = content?.blockers?.includes("quota");
  const blockedByDate = !blockedByQuota && content?.blockers?.includes("date");

  return (
    <AlertDialog open={!!action} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        {content && (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <content.icon className="size-5 text-muted-foreground" aria-hidden="true" />
                {content.title}
              </AlertDialogTitle>
              <AlertDialogDescription>{content.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <ul className="flex flex-col gap-2">{content.rows.filter(Boolean)}</ul>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
              {blockedByQuota ? (
                <Button asChild>
                  <Link href="/dashboard/billing">Voir les formules</Link>
                </Button>
              ) : blockedByDate ? (
                <Button onClick={() => onEditFirst(job)}>Modifier les dates</Button>
              ) : (
                <AlertDialogAction
                  disabled={busy}
                  className={cn(content.destructive && "bg-destructive text-white hover:bg-destructive/90")}
                  onClick={(e) => {
                    e.preventDefault();
                    if (action.type === "republish" && noCredit) onPayLastMinute(job);
                    else onConfirm(action);
                  }}
                >
                  {busy ? "Un instant…" : content.confirm}
                </AlertDialogAction>
              )}
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
