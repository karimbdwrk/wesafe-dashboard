"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ChevronLeft, ChevronRight, Pencil, Zap } from "lucide-react";

import { AccountModeration } from "@/app/(main)/dashboard/_components/account-moderation";
import { CreditLedger } from "@/app/(main)/dashboard/_components/credit-ledger";
import { GiftButton } from "@/app/(main)/dashboard/_components/gift-dialog";
import { OnboardingReminder } from "@/app/(main)/dashboard/_components/onboarding-reminder";
import { PaymentHistory } from "@/app/(main)/dashboard/_components/payment-history";
import {
  DetailSection,
  ListGroup,
  PageHeader,
  Pill,
  SearchField,
  Segmented,
  SelectableRow,
  SplitView,
} from "@/app/(main)/dashboard/_components/space-ui";
import { RemoveTrainerDialog } from "@/app/(main)/dashboard/formation/_components/training-ui";
import { Button } from "@/components/ui/button";
import { isPendingCompany, isPendingProfile } from "@/lib/admin/pending";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { AccountStatusPanel, companyRecap, DocumentRecap, useCandidateRecap } from "./account-review";
import { IdVerificationModal, SocialSecurityModal, StatusChip, StatusModal, UserDocumentsSheet } from "./columns";

/**
 * Back-office des comptes : liste maître (recherche, filtre « En attente »)
 * et fiche détaillée où se prennent les décisions. Les modales de décision
 * sont celles de columns.jsx (candidats) et de data-table.jsx (entreprises,
 * ouvertes par événement window).
 */

/** Comptes par page dans la liste. */
const PAGE_SIZE = 15;

const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const fullName = (p) => [p.firstname, p.lastname].filter(Boolean).join(" ") || p.email || "Candidat";
const formatDate = (iso, opts = { day: "numeric", month: "short", year: "numeric" }) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", opts) : null;
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

const PLANS = {
  standard: "Standard",
  standard_plus: "Standard Plus",
  premium: "Premium",
};

const COMPANY_STATUS = {
  active: { chip: "verified", label: "Active" },
  pending: { chip: "pending", label: "À valider" },
  rejected: { chip: "rejected", label: "Refusée" },
  suspended: { chip: "suspended", label: "Suspendue" },
  deleted: { chip: "none", label: "Supprimée" },
};

const PROFILE_STATUS = {
  verified: { chip: "verified", label: "Profil validé" },
  pending: { chip: "pending", label: "À valider" },
  rejected: { chip: "rejected", label: "Refusé" },
  suspended: { chip: "suspended", label: "Suspendu" },
  deleted: { chip: "none", label: "Supprimé" },
};

const DOC_STATUS = {
  pending: { chip: "pending", label: "À vérifier" },
  verified: { chip: "verified", label: "Vérifiée" },
  rejected: { chip: "rejected", label: "Refusée" },
};

const ID_TYPES = {
  national_id: "Carte nationale d'identité",
  passport: "Passeport",
  residence_permit: "Titre de séjour",
};

const GENDERS = { male: "Homme", female: "Femme", homme: "Homme", femme: "Femme" };

// ─── Briques ─────────────────────────────────────────────────────────────────

export function Avatar({ url, name, square, className }) {
  const [failed, setFailed] = useState(null);
  const letters = (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  const shape = square ? "rounded-[22%]" : "rounded-full";
  if (url && failed !== url) {
    return (
      // biome-ignore lint/performance/noImgElement: image hébergée sur Supabase Storage, domaine non déclaré pour next/image
      <img
        src={url}
        alt=""
        onError={() => setFailed(url)}
        className={cn("size-9 shrink-0 bg-white object-cover", shape, square && "border border-border/60", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center bg-primary/10 font-semibold text-primary text-xs",
        shape,
        className,
      )}
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}

/** Pastille de statut qui ouvre la modale de décision correspondante. */
export function ChipButton({ status, label, onClick, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="group rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <StatusChip status={status} label={label} />
    </button>
  );
}

export const Missing = ({ children }) => <span className="text-muted-foreground text-sm">{children}</span>;

/** Ligne « libellé — contrôle » d'une liste groupée. */
export function CheckRow({ label, hint, children }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{label}</span>
        {hint && <span className="mt-0.5 block truncate text-muted-foreground text-xs">{hint}</span>}
      </span>
      {children}
    </li>
  );
}

export function InfoList({ rows }) {
  const visible = rows.filter(([, value]) => value != null && value !== "");
  if (!visible.length) return <Missing>Aucune information renseignée.</Missing>;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {visible.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="mt-0.5 break-words text-sm">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DetailHeader({ avatar, title, badges, lines, onEdit }) {
  return (
    // Sous lg, la fiche s'ouvre en panneau avec une croix en haut à droite : marge pour elle
    <header className="flex flex-wrap items-start gap-4 px-6 pt-6 pb-5 max-lg:pr-12">
      {avatar}
      <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5rem)]">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-xl leading-tight tracking-[-0.015em]">{title}</h2>
          {badges}
        </div>
        {lines.filter(Boolean).map((line) => (
          <p key={line} className="mt-1 break-words text-muted-foreground text-sm">
            {line}
          </p>
        ))}
      </div>
      {onEdit && (
        <Button variant="outline" size="sm" className="shrink-0 rounded-full max-sm:ml-20" onClick={onEdit}>
          <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
          Modifier
        </Button>
      )}
    </header>
  );
}

const BeginnerPill = () => <Pill className="bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">Débutant</Pill>;

// ─── Fiches ──────────────────────────────────────────────────────────────────

function CandidateDetail({ profile, onProfilesChange, onProDocsChange: notifyProDocs }) {
  // Documents pro relus pour le récapitulatif après chaque décision
  const [docsVersion, setDocsVersion] = useState(0);
  const onProDocsChange = (...args) => {
    setDocsVersion((v) => v + 1);
    notifyProDocs?.(...args);
  };
  const recap = useCandidateRecap(profile, docsVersion);
  const [statusOpen, setStatusOpen] = useState(false);
  // Les modales modifient row.original puis appellent onChange : on clone la
  // ligne pour que la liste (filtre « En attente ») se mette à jour.
  const row = { original: profile };
  const touch = () => onProfilesChange((prev) => prev.map((p) => (p.id === profile.id ? { ...p } : p)));
  const signature = DOC_STATUS[profile.signature_status];
  // Compte formateur éventuel (table trainers, même id que le profil)
  const [isTrainer, setIsTrainer] = useState(false);
  const [removingTrainer, setRemovingTrainer] = useState(false);
  // Droits de l'admin connecté (super admin : tout)
  const access = useAdminAccess();
  useEffect(() => {
    supabase
      .from("trainers")
      .select("id", { count: "exact", head: true })
      .eq("id", profile.id)
      .then(({ count }) => setIsTrainer((count ?? 0) > 0));
  }, [profile.id]);

  return (
    <div>
      <DetailHeader
        avatar={<Avatar url={profile.avatar_url} name={fullName(profile)} className="size-16 text-lg" />}
        title={fullName(profile)}
        badges={
          (profile.is_beginner || isTrainer) && (
            <>
              {profile.is_beginner && <BeginnerPill />}
              {isTrainer && <Pill className="bg-primary/10 text-primary">Formateur</Pill>}
            </>
          )
        }
        lines={[
          [profile.email, profile.phone].filter(Boolean).join(" · "),
          [
            profile.city && `${profile.city}${profile.department_code ? ` (${profile.department_code})` : ""}`,
            profile.created_at && `Inscrit le ${formatDate(profile.created_at)}`,
          ]
            .filter(Boolean)
            .join(" · "),
        ]}
        onEdit={can(access, "candidates", "update") ? () => emit("openProfileDrawer", profile) : undefined}
      />

      {profile.profile_status === "rejected" && profile.reject_message && (
        <p className="mx-6 mb-5 rounded-xl bg-red-500/8 px-4 py-3 text-red-700 text-sm dark:text-red-300">
          <span className="font-medium">Motif du refus : </span>
          {profile.reject_message}
        </p>
      )}

      <AccountStatusPanel
        status={PROFILE_STATUS[profile.profile_status] ?? PROFILE_STATUS.pending}
        hint="Un profil validé peut postuler aux offres."
        groups={recap.groups}
        loading={recap.loading}
        onReview={() => setStatusOpen(true)}
        readOnly={!can(access, "candidates", "validate")}
      />
      <StatusModal
        row={row}
        open={statusOpen}
        onOpenChange={setStatusOpen}
        recap={<DocumentRecap {...recap} />}
        updateRowStatus={(status) =>
          onProfilesChange((prev) => prev.map((p) => (p.id === profile.id ? { ...p, profile_status: status } : p)))
        }
      />

      <DetailSection title="Documents">
        <ListGroup>
          <CheckRow label="Pièce d'identité" hint={ID_TYPES[profile.id_type]}>
            {profile.id_type ? <IdVerificationModal row={row} onChange={touch} /> : <Missing>Non envoyée</Missing>}
          </CheckRow>
          <CheckRow label="Sécurité sociale">
            {profile.social_security_verification_status ? (
              <SocialSecurityModal row={row} onChange={touch} />
            ) : (
              <Missing>Non envoyée</Missing>
            )}
          </CheckRow>
          <CheckRow label="Signature">
            {signature ? (
              <ChipButton
                status={signature.chip}
                label={signature.label}
                onClick={() => emit("openSignatureDialog", profile)}
              />
            ) : (
              <Missing>Non envoyée</Missing>
            )}
          </CheckRow>
        </ListGroup>
      </DetailSection>

      <DetailSection title="Documents professionnels">
        {profile.is_beginner && (
          <p className="text-muted-foreground text-sm">
            Débute dans la sécurité : aucune carte pro ni diplôme n&apos;est attendu.
          </p>
        )}
        <ListGroup>
          {[
            ["user_cnaps_cards", "Cartes CNAPS", "CNAPS"],
            ["user_diplomas", "Diplômes", "Diplômes"],
            ["user_certifications", "Certifications", "Certifs"],
          ].map(([table, label, badge]) => (
            <li key={table}>
              <UserDocumentsSheet
                variant="row"
                userId={profile.id}
                tableName={table}
                typeLabel={label}
                badgeLabel={badge}
                ownerName={fullName(profile)}
                onChange={onProDocsChange}
              />
            </li>
          ))}
        </ListGroup>
      </DetailSection>

      {isTrainer && can(access, "trainers", "delete") && (
        <DetailSection title="Formateur">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 sm:flex-row sm:items-center">
            <p className="flex-1 text-muted-foreground text-sm">
              Ce candidat a aussi un compte formateur. S&apos;il a été créé par erreur, retirez ce statut : il restera
              candidat.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setRemovingTrainer(true)}
            >
              Retirer le statut
            </Button>
          </div>
          <RemoveTrainerDialog
            open={removingTrainer}
            onOpenChange={setRemovingTrainer}
            trainerId={profile.id}
            name={fullName(profile)}
            onRemoved={() => setIsTrainer(false)}
          />
        </DetailSection>
      )}

      <DetailSection title="Informations">
        <InfoList
          rows={[
            ["Genre", GENDERS[profile.gender?.toLowerCase?.()] ?? profile.gender],
            ["Date de naissance", formatDate(profile.birthday, { day: "numeric", month: "long", year: "numeric" })],
            ["Nationalité", profile.nationality],
            ["Code postal", profile.postcode],
            ["Ancien militaire", profile.former_soldier == null ? null : profile.former_soldier ? "Oui" : "Non"],
          ]}
        />
      </DetailSection>

      {profile.profile_status === "pending" && (
        <DetailSection title="Dossier d'inscription">
          <OnboardingReminder
            type="candidate"
            id={profile.id}
            status={profile.profile_status}
            canSend={can(access, "candidates", "update")}
          />
        </DetailSection>
      )}

      {can(access, "candidates", "delete") && (
        <DetailSection title="Accès au compte">
          <AccountModeration
            as="div"
            type="candidate"
            id={profile.id}
            status={profile.profile_status}
            deletionDate={profile.deletion_date}
            onChange={({ status, deletion_date }) =>
              onProfilesChange((prev) =>
                prev.map((p) => (p.id === profile.id ? { ...p, profile_status: status, deletion_date } : p)),
              )
            }
          />
        </DetailSection>
      )}
    </div>
  );
}

function CompanyDetail({ company, onCompaniesChange }) {
  const status = COMPANY_STATUS[company.company_status];
  const kbis = DOC_STATUS[company.kbis_verification_status];
  const signature = DOC_STATUS[company.signature_status];
  const stamp = DOC_STATUS[company.stamp_status];
  const credits = company.last_minute_credits ?? 0;
  const access = useAdminAccess();
  const [ledgerKey, setLedgerKey] = useState(0);

  return (
    <div>
      <DetailHeader
        avatar={<Avatar url={company.logo_url} name={company.name} square className="size-16 text-lg" />}
        title={company.name || "Entreprise"}
        lines={[
          company.email,
          [
            company.siret && `SIRET ${company.siret}`,
            company.created_at && `Inscrite le ${formatDate(company.created_at)}`,
          ]
            .filter(Boolean)
            .join(" · "),
        ]}
        onEdit={can(access, "companies", "update") ? () => emit("openCompanySheet", company) : undefined}
      />

      <AccountStatusPanel
        status={status}
        hint="Une entreprise active peut publier des offres."
        groups={companyRecap(company)}
        onReview={() => emit("openCompanyStatusDialog", company)}
        readOnly={!can(access, "companies", "validate")}
      />

      <DetailSection title="Documents">
        <ListGroup>
          <CheckRow label="Extrait K-BIS">
            {company.kbis_url ? (
              <ChipButton
                status={kbis?.chip ?? "none"}
                label={kbis?.label ?? "Non vérifié"}
                onClick={() => emit("openKbisStatusDialog", company)}
              />
            ) : (
              <Missing>Non envoyé</Missing>
            )}
          </CheckRow>
          <CheckRow label="Signature">
            {signature ? (
              <ChipButton
                status={signature.chip}
                label={signature.label}
                onClick={() => emit("openCompanySignatureDialog", company)}
              />
            ) : (
              <Missing>Non envoyée</Missing>
            )}
          </CheckRow>
          <CheckRow label="Tampon">
            {stamp ? (
              <ChipButton
                status={stamp.chip}
                label={stamp.label}
                onClick={() => emit("openCompanyStampDialog", company)}
              />
            ) : (
              <Missing>Non envoyé</Missing>
            )}
          </CheckRow>
        </ListGroup>
      </DetailSection>

      <DetailSection title="Abonnement">
        <InfoList
          rows={[
            ["Offre", PLANS[company.subscription_status] ?? "Aucune"],
            [
              "Crédits Last Minute",
              <span key="credits" className="inline-flex items-center gap-1 tabular-nums">
                <Zap
                  className={cn("size-3.5", credits ? "text-amber-500" : "text-muted-foreground")}
                  aria-hidden="true"
                />
                {credits}
              </span>,
            ],
          ]}
        />
        <GiftButton
          type="company"
          id={company.id}
          name={company.name}
          className="mt-3 w-fit"
          onApplied={(r) => {
            setLedgerKey((k) => k + 1);
            onCompaniesChange((prev) =>
              prev.map((c) =>
                c.id === company.id
                  ? {
                      ...c,
                      ...(r.subscription_status && { subscription_status: r.subscription_status }),
                      ...(r.last_minute_credits != null && { last_minute_credits: r.last_minute_credits }),
                    }
                  : c,
              ),
            );
          }}
        />
      </DetailSection>

      <DetailSection title="Crédits Last Minute">
        <CreditLedger
          companyId={company.id}
          refreshKey={ledgerKey}
          onBalance={(n) =>
            onCompaniesChange((prev) => prev.map((c) => (c.id === company.id ? { ...c, last_minute_credits: n } : c)))
          }
        />
      </DetailSection>

      <DetailSection title="Paiements">
        <PaymentHistory account="company" accountId={company.id} refreshKey={ledgerKey} compact />
      </DetailSection>

      {company.description && (
        <DetailSection title="Présentation">
          <p className="whitespace-pre-line text-sm leading-relaxed">{company.description}</p>
        </DetailSection>
      )}

      {company.company_status === "pending" && (
        <DetailSection title="Dossier d'inscription">
          <OnboardingReminder
            type="company"
            id={company.id}
            status={company.company_status}
            canSend={can(access, "companies", "update")}
          />
        </DetailSection>
      )}

      {can(access, "companies", "delete") && (
        <DetailSection title="Accès au compte">
          <AccountModeration
            as="div"
            type="company"
            id={company.id}
            status={company.company_status}
            deletionDate={company.deletion_date}
            onChange={({ status, deletion_date }) =>
              onCompaniesChange((prev) =>
                prev.map((c) => (c.id === company.id ? { ...c, company_status: status, deletion_date } : c)),
              )
            }
          />
        </DetailSection>
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function UsersBrowser({
  profiles,
  companies,
  proDocs,
  tab,
  pendingOnly,
  onPendingOnlyChange,
  onProfilesChange,
  onCompaniesChange,
  onProDocsChange,
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState({ profiles: null, companies: null });
  const [page, setPage] = useState(0);
  const listTopRef = useRef(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Fiche demandée par l'URL (?id=<id>), par ex. depuis un contrat ou l'accueil
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) return;
    setSelected((s) => ({ ...s, [tab]: id }));
    setMobileOpen(true);
  }, [tab]);

  // Ligne sélectionnée visible dans la liste une fois les comptes chargés
  const hasRows = profiles.length + companies.length > 0;
  useEffect(() => {
    if (!hasRows) return;
    requestAnimationFrame(() => document.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" }));
  }, [hasRows]);

  const isCompanies = tab === "companies";
  const pendingProfiles = useMemo(() => profiles.filter((p) => isPendingProfile(p, proDocs)), [profiles, proDocs]);
  const pendingCompanies = useMemo(() => companies.filter(isPendingCompany), [companies]);

  const query = search.trim().toLowerCase();
  const source = isCompanies ? (pendingOnly ? pendingCompanies : companies) : pendingOnly ? pendingProfiles : profiles;
  const visible = useMemo(() => {
    if (!query) return source;
    return source.filter((r) =>
      (isCompanies
        ? [r.name, r.email, r.siret]
        : [r.firstname, r.lastname, `${r.firstname ?? ""} ${r.lastname ?? ""}`, r.email, r.phone, r.city]
      ).some((v) => v?.toString().toLowerCase().includes(query)),
    );
  }, [source, query, isCompanies]);

  // Premier compte de la liste sélectionné par défaut (comme une boîte mail)
  const selectedId = selected[tab];
  const current = visible.find((r) => r.id === selectedId) ?? (selectedId ? null : visible[0]) ?? null;

  // Pagination : la page est ramenée dans les bornes si la liste raccourcit
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageIndex = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE);
  const goToPage = (next) => {
    setPage(next);
    listTopRef.current?.scrollIntoView({ block: "nearest" });
  };

  // Fiche ouverte par l'URL : afficher la page qui la contient (une fois les comptes chargés)
  const urlPageDone = useRef(false);
  useEffect(() => {
    if (urlPageDone.current || !hasRows || !selectedId) return;
    urlPageDone.current = true;
    const index = visible.findIndex((r) => r.id === selectedId);
    if (index >= PAGE_SIZE) setPage(Math.floor(index / PAGE_SIZE));
  }, [hasRows, selectedId, visible]);

  const select = (id) => {
    setSelected((s) => ({ ...s, [tab]: id }));
    setMobileOpen(true);
  };

  const pendingCount = isCompanies ? pendingCompanies.length : pendingProfiles.length;
  const total = isCompanies ? companies.length : profiles.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isCompanies ? "Entreprises" : "Candidats"}
        description={`${plural(total, isCompanies ? "entreprise" : "candidat")}${
          pendingCount ? ` · ${plural(pendingCount, "compte attend", "comptes attendent")} une vérification` : ""
        }.`}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Segmented
          label="Filtrer les comptes"
          value={pendingOnly ? "pending" : "all"}
          onChange={(v) => {
            onPendingOnlyChange(v === "pending");
            setPage(0);
          }}
          options={[
            { key: "all", label: "Tous" },
            { key: "pending", label: "En attente", count: pendingCount },
          ]}
        />
        <SearchField
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(0);
          }}
          placeholder={isCompanies ? "Nom, e-mail ou SIRET" : "Nom, e-mail, téléphone ou ville"}
          className="md:ml-auto md:w-72"
        />
      </div>

      <div className="flex min-h-0 flex-col lg:h-[calc(100dvh-15rem)] lg:min-h-[32rem]">
        <SplitView
          detailLabel={isCompanies ? "Fiche entreprise" : "Fiche candidat"}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          empty={
            <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
              {isCompanies ? "Sélectionnez une entreprise." : "Sélectionnez un candidat."}
            </div>
          }
          detail={
            current &&
            (isCompanies ? (
              <CompanyDetail key={current.id} company={current} onCompaniesChange={onCompaniesChange} />
            ) : (
              <CandidateDetail
                key={current.id}
                profile={current}
                onProfilesChange={onProfilesChange}
                onProDocsChange={onProDocsChange}
              />
            ))
          }
          list={
            visible.length === 0 ? (
              <p className="py-10 text-center text-muted-foreground text-sm">
                {query
                  ? "Aucun résultat pour cette recherche."
                  : pendingOnly
                    ? "Aucun compte en attente : tout est à jour."
                    : "Aucun compte."}
              </p>
            ) : (
              <>
                <div ref={listTopRef} aria-hidden="true" />
                <ListGroup>
                  {pageRows.map((r) => {
                    const pending = isCompanies ? isPendingCompany(r) : isPendingProfile(r, proDocs);
                    const blocked = isCompanies
                      ? COMPANY_STATUS[r.company_status]?.chip
                      : { rejected: "rejected", suspended: "suspended" }[r.profile_status];
                    const name = isCompanies ? r.name || "Entreprise" : fullName(r);
                    const plan = isCompanies && r.subscription_status !== "standard" && PLANS[r.subscription_status];
                    return (
                      <SelectableRow
                        key={r.id}
                        selected={current?.id === r.id}
                        onSelect={() => select(r.id)}
                        leading={
                          <Avatar
                            url={isCompanies ? r.logo_url : r.avatar_url}
                            name={name}
                            square={isCompanies}
                            className="mt-0.5"
                          />
                        }
                        title={name}
                        trailing={
                          pending ? (
                            <Pill className="bg-amber-500/12 text-amber-700 dark:text-amber-300">À vérifier</Pill>
                          ) : r.profile_status === "deleted" || r.company_status === "deleted" ? (
                            <Pill className="bg-muted text-muted-foreground">Supprimé</Pill>
                          ) : blocked === "rejected" || blocked === "suspended" ? (
                            <Pill className="bg-red-500/10 text-red-700 dark:text-red-400">
                              {blocked === "rejected" ? "Refusé" : "Suspendu"}
                            </Pill>
                          ) : null
                        }
                        subtitle={
                          isCompanies
                            ? r.email
                            : r.city
                              ? `${r.city}${r.department_code ? ` (${r.department_code})` : ""}`
                              : r.email
                        }
                        badges={
                          (!isCompanies && r.is_beginner) || plan ? (
                            <>
                              {!isCompanies && r.is_beginner && <BeginnerPill />}
                              {plan && <Pill className="bg-primary/10 text-primary">{plan}</Pill>}
                            </>
                          ) : null
                        }
                        meta={r.created_at && `Inscrit${isCompanies ? "e" : ""} le ${formatDate(r.created_at)}`}
                      />
                    );
                  })}
                </ListGroup>
                {pageCount > 1 && (
                  <nav
                    aria-label="Pagination"
                    className="sticky bottom-0 flex items-center justify-between gap-3 rounded-full border border-border/60 bg-background/85 py-1 pr-1 pl-4 shadow-xs backdrop-blur-md supports-[backdrop-filter]:bg-background/70"
                  >
                    <p className="text-muted-foreground text-sm tabular-nums">
                      {pageIndex * PAGE_SIZE + 1}–{pageIndex * PAGE_SIZE + pageRows.length} sur {visible.length}
                    </p>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        disabled={pageIndex === 0}
                        onClick={() => goToPage(pageIndex - 1)}
                        aria-label="Page précédente"
                      >
                        <ChevronLeft className="size-4" aria-hidden="true" />
                      </Button>
                      <span className="min-w-14 text-center text-sm tabular-nums" aria-live="polite">
                        {pageIndex + 1} / {pageCount}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-full"
                        disabled={pageIndex >= pageCount - 1}
                        onClick={() => goToPage(pageIndex + 1)}
                        aria-label="Page suivante"
                      >
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </nav>
                )}
              </>
            )
          }
        />
      </div>
    </div>
  );
}
