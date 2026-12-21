import { cache } from "react";

import Link from "next/link";
import { notFound } from "next/navigation";

import { BadgeCheck, Building2, ChevronRight, Globe, Mail, MapPin, Phone } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { centerPath } from "@/lib/public-paths";
import { pageMetadata } from "@/lib/seo";
import { hasRealDescription, seoDescription } from "@/lib/seo/text";
import { FUNDING_OPTIONS, formatPrice, formatSessionDates, locationLabel } from "@/lib/training/catalog";
import {
  excerpt,
  fetchPublicTraining,
  formatAddress,
  hasVerifiedBadge,
  PUBLIC_SITE_URL,
  seatsLeft,
  websiteHref,
} from "@/lib/training/public";
import { capitalize, trainingTypeLink } from "@/lib/training-landings";

const getTraining = cache(fetchPublicTraining);

const COURSE_MODE = { onsite: "onsite", remote: "online", hybrid: "blended" };

/**
 * Résumé construit à partir des données de la formation, quand sa description
 * n'est pas exploitable : « Formation SST à Bordeaux par NextSkill : 14 h,
 * 500 €, prochaine session le 21/12/2026. Réservez sur WeSafe. »
 */
function trainingSummary(training) {
  const label = training.training_categories?.label ?? training.title;
  const place = training.location_type === "remote" ? "à distance" : training.city ? `à ${training.city}` : null;
  const center = training.training_centers?.name;
  const next = training.openSessions?.[0]?.start_date;
  const details = [
    training.duration_hours ? `${Number(training.duration_hours).toLocaleString("fr-FR")} h` : null,
    formatPrice(training.price_cents) || null,
    next ? `prochaine session le ${new Date(next).toLocaleDateString("fr-FR")}` : null,
  ].filter(Boolean);
  const head = ["Formation", label, place, center ? `par ${center}` : null].filter(Boolean).join(" ");
  return `${head}${details.length ? ` : ${details.join(", ")}` : ""}. Réservez sur WeSafe.`;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const training = await getTraining(id);
  if (!training) return { title: "Formation introuvable", robots: { index: false } };

  const center = training.training_centers;
  const place = training.location_type === "remote" ? "à distance" : training.city;
  const title = `${training.title}${place ? ` ${place === "à distance" ? place : `à ${place}`}` : ""}`;
  const description = seoDescription(training.description, trainingSummary(training));

  return pageMetadata({
    title,
    description,
    path: `/formations/${id}`,
    image: center?.logo_url,
    squareImage: true,
  });
}

function courseJsonLd(training) {
  const center = training.training_centers;
  const provider = {
    "@type": "EducationalOrganization",
    name: center?.name,
    url: `${PUBLIC_SITE_URL}${centerPath({ id: training.center_id, name: training.training_centers?.name })}`,
  };
  const location =
    training.location_type === "remote"
      ? undefined
      : {
          "@type": "Place",
          name: center?.name,
          address: {
            "@type": "PostalAddress",
            streetAddress: training.street ?? undefined,
            postalCode: training.postcode ?? undefined,
            addressLocality: training.city ?? undefined,
            addressCountry: "FR",
          },
        };

  return {
    "@type": "Course",
    name: training.title,
    description: hasRealDescription(training.description)
      ? excerpt(training.description, 500)
      : trainingSummary(training),
    url: `${PUBLIC_SITE_URL}/formations/${training.id}`,
    provider,
    inLanguage: "fr",
    coursePrerequisites: training.prerequisites || undefined,
    educationalCredentialAwarded: training.training_categories?.label,
    offers:
      training.price_cents != null
        ? {
            "@type": "Offer",
            category: "Paid",
            price: (training.price_cents / 100).toFixed(2),
            priceCurrency: "EUR",
          }
        : undefined,
    hasCourseInstance: training.openSessions.map((s) => ({
      "@type": "CourseInstance",
      courseMode: COURSE_MODE[training.location_type] ?? "onsite",
      startDate: s.start_date,
      endDate: s.end_date,
      location,
      courseWorkload: training.duration_hours ? `PT${Number(training.duration_hours)}H` : undefined,
    })),
  };
}

export default async function FormationPage({ params }) {
  const { id } = await params;
  const training = await getTraining(id);
  if (!training) notFound();

  const center = training.training_centers;
  const funding = FUNDING_OPTIONS.filter((f) => training.funding_options?.includes(f.code));
  const address = training.location_type === "remote" ? null : formatAddress(training);
  const next = training.openSessions[0];

  const facts = [
    {
      label: "Lieu",
      value:
        training.location_type === "remote"
          ? "À distance"
          : `${training.city || "Communiqué par le centre"}${training.location_type === "hybrid" ? ` · ${locationLabel("hybrid")}` : ""}`,
    },
    training.duration_hours && {
      label: "Durée",
      value: `${Number(training.duration_hours).toLocaleString("fr-FR")} heures`,
    },
    training.price_cents != null && { label: "Prix", value: formatPrice(training.price_cents) },
    next && { label: "Prochaine session", value: formatSessionDates(next.start_date, next.end_date) },
  ].filter(Boolean);

  return (
    <div className="mt-16 min-h-screen bg-background">
      <JsonLd data={courseJsonLd(training)} />

      <div className="mx-auto max-w-6xl px-6 pt-6 pb-20 md:pt-10">
        <Breadcrumbs
          items={[
            { name: "Accueil", path: "/" },
            { name: "Formations", path: "/formations" },
            ...(training.category_code
              ? [
                  {
                    name: capitalize(trainingTypeLink(training.category_code).name),
                    path: trainingTypeLink(training.category_code).path,
                  },
                ]
              : []),
            { name: training.title.trim(), path: `/formations/${training.id}` },
          ]}
        />

        <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
          <article className="min-w-0">
            <header>
              {training.training_categories?.label && (
                <p className="font-semibold text-[0.8125rem] text-primary tracking-[0.01em]">
                  {training.training_categories.label}
                </p>
              )}
              <h1 className="mt-2 text-balance font-(family-name:--font-heading) font-bold text-[2rem] text-foreground leading-[1.1] tracking-[-0.025em] md:text-[2.5rem]">
                {training.title}
              </h1>
              {center && (
                <Link
                  href={centerPath({ id: training.center_id, name: training.training_centers?.name })}
                  className="mt-3 inline-flex items-center gap-1.5 text-[0.9375rem] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {center.name}
                  {hasVerifiedBadge(center.subscription_status) && (
                    <BadgeCheck className="size-4 text-primary" aria-label="Centre vérifié" />
                  )}
                </Link>
              )}
            </header>

            <dl className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-border/70 bg-border/70 md:grid-cols-4">
              {facts.map((f) => (
                <div key={f.label} className="bg-card px-4 py-3.5">
                  <dt className="text-[0.75rem] text-muted-foreground">{f.label}</dt>
                  <dd className="mt-0.5 font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">
                    {f.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-10 space-y-10">
              {training.description && (
                <Section id="description" title="Présentation">
                  <p className="whitespace-pre-line text-[0.9375rem] text-foreground/90 leading-relaxed">
                    {training.description}
                  </p>
                </Section>
              )}

              {training.prerequisites && (
                <Section id="prerequis" title="Prérequis">
                  <p className="whitespace-pre-line text-[0.9375rem] text-foreground/90 leading-relaxed">
                    {training.prerequisites}
                  </p>
                </Section>
              )}

              <Section id="sessions" title="Sessions ouvertes">
                {training.openSessions.length > 0 ? (
                  <ul className="divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/70 bg-card">
                    {training.openSessions.map((s) => {
                      const left = seatsLeft(s);
                      return (
                        <li key={s.id} className="flex items-start justify-between gap-4 px-5 py-4">
                          <div className="min-w-0">
                            <p className="font-semibold text-[0.9375rem] text-foreground tracking-[-0.01em]">
                              {formatSessionDates(s.start_date, s.end_date)}
                            </p>
                            {s.schedule_details && (
                              <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{s.schedule_details}</p>
                            )}
                            {s.registration_deadline && (
                              <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                                Inscriptions jusqu&apos;au {formatSessionDates(s.registration_deadline)}
                              </p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 font-medium text-[0.75rem] ${
                              left <= 3
                                ? "bg-amber-500/12 text-amber-700 dark:text-amber-400"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {left === 1 ? "Dernière place" : `${left} places`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[0.9375rem] text-muted-foreground">
                    Aucune session ouverte à la réservation pour le moment.
                  </p>
                )}
              </Section>

              {funding.length > 0 && (
                <Section id="financements" title="Financements acceptés">
                  <ul className="flex flex-wrap gap-1.5">
                    {funding.map((f) => (
                      <li
                        key={f.code}
                        className="rounded-full bg-muted px-3 py-1.5 font-medium text-[0.8125rem] text-foreground/80"
                      >
                        {f.label}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </div>
          </article>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-[24px] border border-border/70 bg-card p-6 shadow-[0_16px_40px_-24px_rgb(0_0_0/0.25)]">
              <h2 className="text-headline text-foreground">Réserver une place</h2>
              <p className="mt-2 text-[0.875rem] text-muted-foreground leading-relaxed">
                Gratuit dans l&apos;app WeSafe. Le centre confirme votre place, puis vous réglez directement auprès de
                lui.
              </p>
              <AppStoreBadges height={38} className="mt-5" />
            </div>

            {center && (
              <div className="overflow-hidden rounded-[24px] border border-border/70 bg-card">
                <Link
                  href={centerPath({ id: training.center_id, name: training.training_centers?.name })}
                  className="group flex items-center gap-3 p-5 transition-colors hover:bg-muted/40"
                >
                  {center.logo_url ? (
                    // biome-ignore lint/performance/noImgElement: logo du bucket public
                    <img
                      src={center.logo_url}
                      alt=""
                      className="size-11 shrink-0 rounded-xl border border-border/60 bg-white object-cover"
                    />
                  ) : (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted">
                      <Building2 className="size-5 text-muted-foreground" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.75rem] text-muted-foreground">Centre de formation</span>
                    <span className="flex items-center gap-1 font-semibold text-[0.9375rem] text-foreground">
                      <span className="truncate">{center.name}</span>
                      {hasVerifiedBadge(center.subscription_status) && (
                        <BadgeCheck className="size-4 shrink-0 text-primary" aria-label="Centre vérifié" />
                      )}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <ul className="divide-y divide-border/60 border-border/60 border-t text-[0.875rem]">
                  {address && <ContactRow icon={MapPin}>{address}</ContactRow>}
                  {center.phone && (
                    <ContactRow icon={Phone} href={`tel:${center.phone}`}>
                      {center.phone}
                    </ContactRow>
                  )}
                  {center.email && (
                    <ContactRow icon={Mail} href={`mailto:${center.email}`}>
                      {center.email}
                    </ContactRow>
                  )}
                  {center.website && (
                    <ContactRow icon={Globe} href={websiteHref(center.website)} external>
                      {center.website.replace(/^https?:\/\//, "")}
                    </ContactRow>
                  )}
                </ul>
              </div>
            )}

            <p className="px-1 text-[0.75rem] text-muted-foreground leading-relaxed">
              Prix indicatif communiqué par le centre. WeSafe vérifie les documents légaux des centres et les
              qualifications des formateurs avant toute publication.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="mb-3 font-semibold text-[1.125rem] text-foreground tracking-[-0.01em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ContactRow({ icon: Icon, href, external, children }) {
  const content = (
    <>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </>
  );
  return (
    <li>
      {href ? (
        <a
          href={href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
          className="flex gap-3 px-5 py-3 text-foreground transition-colors hover:bg-muted/40"
        >
          {content}
        </a>
      ) : (
        <div className="flex gap-3 px-5 py-3 text-muted-foreground">{content}</div>
      )}
    </li>
  );
}
