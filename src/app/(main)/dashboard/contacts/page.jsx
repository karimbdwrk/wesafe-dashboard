"use client";

/**
 * Mes contacts (table profilelist) : répertoire des profils enregistrés par
 * l'entreprise, comme l'écran profilelist de l'app. Réservé aux abonnements
 * Standard+ et Premium. Les contacts s'ajoutent depuis l'app (scan du QR
 * code, fiche d'un candidat) ; ici on les consulte, on les contacte et on
 * peut les retirer.
 */
import { useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { BookUser, CalendarDays, ExternalLink, Lock, Mail, MapPin, Phone } from "lucide-react";
import { toast } from "sonner";

import {
  DetailSection,
  EmptyState,
  InitialsAvatar,
  ListGroup,
  PageHeader,
  PageSkeleton,
  SearchField,
  SelectableRow,
  SplitView,
  StatusPill,
} from "@/app/(main)/dashboard/_components/space-ui";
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
import { HOBO_EMPLOYER_NOTE, hoboInfo, isHoboCertification } from "@/lib/candidate/hobo";
import { docDisplayLabel, getJobDocumentChecklist, requiredDocCodes } from "@/lib/candidate/job-documents";
import { canUseDirectory } from "@/lib/company-plans";
import { supabase } from "@/lib/supabase/supabaseClient";
import { toneClass } from "@/lib/training/catalog";

const pills = (map) =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, className: toneClass(v.tone) }]));

/** État d'un document attendu pour un métier. */
const DOC_STATE = pills({
  ok: { tone: "success", label: "Vérifié" },
  pending: { tone: "warning", label: "En attente" },
  missing: { tone: "danger", label: "Manquant" },
  expired: { tone: "danger", label: "Expiré" },
  undated: { tone: "warning", label: "Date manquante" },
  declared: { tone: "info", label: "Déclaré" },
});

/** Statut d'un document envoyé ou d'une vérification du profil. */
const VERIFICATION = pills({
  verified: { tone: "success", label: "Vérifié" },
  pending: { tone: "warning", label: "En attente" },
  rejected: { tone: "danger", label: "Refusé" },
  expired: { tone: "danger", label: "Expiré" },
  missing: { tone: "muted", label: "Non fourni" },
});

const PROFILE_FIELDS =
  "id, firstname, lastname, avatar_url, email, phone, city, postcode, birthday, job_categories, driving_licenses, is_beginner, id_verification_status, social_security_verification_status";

const fullName = (p) => [p?.firstname, p?.lastname].filter(Boolean).join(" ") || "Candidat";

const formatDate = (d) => (d ? new Date(d).toLocaleDateString("fr-FR") : null);

const ageOf = (birthday) => {
  if (!birthday) return null;
  const born = new Date(birthday);
  const today = new Date();
  let age = today.getFullYear() - born.getFullYear();
  const m = today.getMonth() - born.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < born.getDate())) age--;
  return age;
};

function Avatar({ profile, size = "md" }) {
  const [broken, setBroken] = useState(false);
  const dim = size === "lg" ? "size-16" : "size-10";
  if (profile?.avatar_url && !broken) {
    return (
      // biome-ignore lint/performance/noImgElement: URL Supabase Storage signée, hors next/image
      <img
        src={profile.avatar_url}
        alt=""
        onError={() => setBroken(true)}
        className={`${dim} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return <InitialsAvatar name={fullName(profile)} />;
}

/** Ligne « libellé … pastille » d'une section de détail. */
function DocLine({ label, map, status }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="min-w-0">{label}</span>
      <StatusPill map={map} status={status} />
    </li>
  );
}

function ContactDetail({ contact, docs, onRemove }) {
  const p = contact.profiles;
  const checklist = getJobDocumentChecklist(p.job_categories, docs, p.driving_licenses);
  const required = requiredDocCodes(p.job_categories);
  const otherDocs = docs.filter(
    (d) => d.status !== "rejected" && !required.has(`${d._category}:${String(d.type).toUpperCase()}`),
  );
  const age = ageOf(p.birthday);
  const place = [p.city, p.postcode && `(${String(p.postcode).slice(0, 2)})`].filter(Boolean).join(" ");

  return (
    <article className="flex flex-col">
      <header className="flex flex-col gap-4 px-6 pt-6 pb-5">
        <div className="flex items-center gap-4">
          <Avatar profile={p} size="lg" />
          <div className="min-w-0">
            <h2 className="font-semibold text-[1.375rem] leading-tight tracking-[-0.02em]">{fullName(p)}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
              {age !== null && <span>{age} ans</span>}
              {place && (
                <span className="flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {place}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.phone && (
            <Button size="sm" variant="outline" className="rounded-full" asChild>
              <a href={`tel:${String(p.phone).replace(/[\s.()-]/g, "")}`}>
                <Phone className="mr-1.5 size-3.5" aria-hidden="true" />
                {p.phone}
              </a>
            </Button>
          )}
          {p.email && (
            <Button size="sm" variant="outline" className="rounded-full" asChild>
              <a href={`mailto:${p.email}`}>
                <Mail className="mr-1.5 size-3.5" aria-hidden="true" />
                Email
              </a>
            </Button>
          )}
          <Button size="sm" variant="outline" className="rounded-full" asChild>
            <Link href={`/profile/${p.id}`} target="_blank" rel="noopener">
              <ExternalLink className="mr-1.5 size-3.5" aria-hidden="true" />
              Profil complet
            </Link>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onRemove(contact)}
          >
            Retirer
          </Button>
        </div>
      </header>

      <DetailSection title={checklist.length > 1 ? "Métiers" : "Métier"}>
        {checklist.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {p.is_beginner
              ? "Débute dans la sécurité : pas encore de document professionnel."
              : "Aucun métier renseigné."}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {checklist.map((job) => (
              <div key={job.id} className="rounded-xl border border-border/60 px-4 py-3">
                <p className="font-medium text-[0.9375rem]">
                  {job.name || job.label}
                  {job.name && <span className="ml-2 text-muted-foreground text-sm">{job.label}</span>}
                </p>
                {job.items.length > 0 && (
                  <ul className="mt-1 divide-y divide-border/60">
                    {job.items.map((item) => (
                      <DocLine key={item.key} label={item.label} map={DOC_STATE} status={item.state} />
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </DetailSection>

      {otherDocs.length > 0 && (
        <DetailSection title="Autres documents">
          <ul className="divide-y divide-border/60">
            {otherDocs.map((d) => {
              // H0B0 : formation (jamais « Expiré »), titre d'habilitation à délivrer par l'employeur
              const hobo = d._category === "certification" && isHoboCertification(d.type) ? hoboInfo(d) : null;
              return (
                <DocLine
                  key={d.id}
                  label={
                    hobo ? (
                      <>
                        {hobo.title}
                        <span className="block text-muted-foreground text-xs">
                          {[hobo.training, hobo.recycle].filter(Boolean).join(" · ")}
                        </span>
                        <span className="block text-muted-foreground text-xs">{HOBO_EMPLOYER_NOTE}</span>
                      </>
                    ) : (
                      docDisplayLabel(d)
                    )
                  }
                  map={VERIFICATION}
                  status={!hobo && d.expires_at && new Date(d.expires_at) <= new Date() ? "expired" : d.status}
                />
              );
            })}
          </ul>
        </DetailSection>
      )}

      <DetailSection title="Vérifications">
        <ul className="divide-y divide-border/60">
          <DocLine label="Pièce d'identité" map={VERIFICATION} status={p.id_verification_status || "missing"} />
          <DocLine
            label="Sécurité sociale"
            map={VERIFICATION}
            status={p.social_security_verification_status || "missing"}
          />
        </ul>
      </DetailSection>
    </article>
  );
}

export default function ContactsPage() {
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [docsByUser, setDocsByUser] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [removeTarget, setRemoveTarget] = useState(null);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: company } = await supabase
        .from("companies")
        .select("subscription_status")
        .eq("id", user.id)
        .maybeSingle();
      const status = company?.subscription_status ?? "standard";
      setPlan(status);
      if (!canUseDirectory(status)) {
        setLoading(false);
        return;
      }

      const { data: rows, error } = await supabase
        .from("profilelist")
        .select(`id, created_at, profiles(${PROFILE_FIELDS})`)
        .eq("company_id", user.id)
        .order("created_at", { ascending: false });
      if (error) {
        toast.error("Impossible de charger vos contacts.");
        setLoading(false);
        return;
      }
      const list = (rows ?? []).filter((r) => r.profiles);
      setContacts(list);
      setSelectedId(list[0]?.id ?? null);

      // Documents pro de tous les contacts, en trois lectures
      const ids = list.map((r) => r.profiles.id);
      if (ids.length) {
        const cols = "id, user_id, type, status, expires_at";
        const [cnaps, diplomas, certs] = await Promise.all([
          supabase.from("user_cnaps_cards").select(cols).in("user_id", ids),
          supabase.from("user_diplomas").select(cols).in("user_id", ids),
          supabase.from("user_certifications").select(`${cols}, issued_at`).in("user_id", ids),
        ]);
        const byUser = {};
        const push = (data, category) => {
          for (const d of data ?? []) {
            if (!byUser[d.user_id]) byUser[d.user_id] = [];
            byUser[d.user_id].push({ ...d, _category: category });
          }
        };
        push(cnaps.data, "cnaps");
        push(diplomas.data, "diploma");
        push(certs.data, "certification");
        setDocsByUser(byUser);
      }
      setLoading(false);
    }
    load();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      [c.profiles.firstname, c.profiles.lastname, c.profiles.city].filter(Boolean).join(" ").toLowerCase().includes(q),
    );
  }, [contacts, query]);

  const selected = contacts.find((c) => c.id === selectedId) ?? null;

  async function handleRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoveTarget(null);
    const { error } = await supabase.from("profilelist").delete().eq("id", target.id);
    if (error) {
      toast.error("Impossible de retirer ce contact.");
      return;
    }
    setContacts((prev) => {
      const next = prev.filter((c) => c.id !== target.id);
      if (selectedId === target.id) setSelectedId(next[0]?.id ?? null);
      return next;
    });
    setMobileOpen(false);
    toast.success(`${fullName(target.profiles)} a été retiré de vos contacts.`);
  }

  if (loading) return <PageSkeleton />;

  if (!canUseDirectory(plan)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Mes contacts" />
        <EmptyState
          icon={Lock}
          title="Réservé aux abonnements Standard+ et Premium"
          description="Enregistrez les profils des candidats que vous scannez ou que vous repérez, et retrouvez-les ici avec leurs métiers et l'état de leurs documents."
          action={
            <Button asChild className="rounded-full">
              <Link href="/dashboard/billing">Voir les abonnements</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:h-[calc(100dvh-7rem)]">
      <PageHeader
        title="Mes contacts"
        description={
          contacts.length
            ? `${contacts.length} profil${contacts.length > 1 ? "s" : ""} enregistré${contacts.length > 1 ? "s" : ""}.`
            : null
        }
      />

      {contacts.length === 0 ? (
        <EmptyState
          icon={BookUser}
          title="Aucun contact pour l'instant"
          description="Dans l'app WeSafe, scannez le QR code d'un candidat ou ouvrez sa fiche, puis touchez « Ajouter au répertoire »."
        />
      ) : (
        <SplitView
          detailLabel="Fiche du contact"
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          empty={
            <div className="flex h-full items-center justify-center p-10 text-muted-foreground text-sm">
              Sélectionnez un contact pour voir sa fiche.
            </div>
          }
          detail={
            selected && (
              <ContactDetail
                key={selected.id}
                contact={selected}
                docs={docsByUser[selected.profiles.id] ?? []}
                onRemove={setRemoveTarget}
              />
            )
          }
          list={
            <>
              <SearchField value={query} onChange={setQuery} placeholder="Rechercher un nom, une ville" />
              {visible.length === 0 ? (
                <p className="py-10 text-center text-muted-foreground text-sm">Aucun contact ne correspond.</p>
              ) : (
                <ListGroup>
                  {visible.map((c) => {
                    const checklist = getJobDocumentChecklist(
                      c.profiles.job_categories,
                      docsByUser[c.profiles.id] ?? [],
                      c.profiles.driving_licenses,
                    );
                    return (
                      <SelectableRow
                        key={c.id}
                        selected={selectedId === c.id}
                        onSelect={() => {
                          setSelectedId(c.id);
                          setMobileOpen(true);
                        }}
                        leading={<Avatar profile={c.profiles} />}
                        title={fullName(c.profiles)}
                        subtitle={
                          [
                            checklist.map((j) => j.label).join(", ") || (c.profiles.is_beginner ? "Débutant" : null),
                            c.profiles.city,
                          ]
                            .filter(Boolean)
                            .join(" · ") || null
                        }
                        meta={
                          <span className="flex items-center gap-1">
                            <CalendarDays className="size-3" aria-hidden="true" />
                            Ajouté le {formatDate(c.created_at)}
                          </span>
                        }
                      />
                    );
                  })}
                </ListGroup>
              )}
            </>
          }
        />
      )}

      <AlertDialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirer ce contact ?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{fullName(removeTarget?.profiles)}</strong> ne sera plus dans vos contacts. Vous pourrez l'ajouter
              à nouveau depuis l'app.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleRemove}
            >
              Retirer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
