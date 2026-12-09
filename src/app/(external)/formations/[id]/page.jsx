import { cache } from "react";

import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowLeft, BadgeCheck, Building2, CalendarDays, Clock, Globe, Info, Mail, MapPin, Phone } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { Button } from "@/components/ui/button";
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

const getTraining = cache(fetchPublicTraining);

const COURSE_MODE = { onsite: "onsite", remote: "online", hybrid: "blended" };

export async function generateMetadata({ params }) {
  const { id } = await params;
  const training = await getTraining(id);
  if (!training) return { title: "Formation introuvable", robots: { index: false } };

  const center = training.training_centers;
  const place = training.location_type === "remote" ? "à distance" : training.city;
  const title = `${training.title}${place ? ` ${place === "à distance" ? place : `à ${place}`}` : ""}`;
  const description =
    excerpt(training.description) ||
    `Formation ${training.training_categories?.label ?? training.title} proposée par ${center?.name ?? "un centre vérifié"}. Réservez votre session dans l'app WeSafe.`;

  return {
    title,
    description,
    alternates: { canonical: `/formations/${id}` },
    openGraph: {
      title,
      description,
      url: `/formations/${id}`,
      siteName: "WeSafe",
      locale: "fr_FR",
      type: "website",
      images: center?.logo_url ? [{ url: center.logo_url }] : undefined,
    },
    twitter: { card: "summary", title, description },
  };
}

function courseJsonLd(training) {
  const center = training.training_centers;
  const provider = {
    "@type": "EducationalOrganization",
    name: center?.name,
    url: `${PUBLIC_SITE_URL}/centres/${training.center_id}`,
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
    "@context": "https://schema.org",
    "@type": "Course",
    name: training.title,
    description: excerpt(training.description, 500) || training.title,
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

  return (
    <div className="mt-16 min-h-screen bg-background">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD généré à partir de données publiées, pas de HTML injecté
        dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd(training)).replace(/</g, "\\u003c") }}
      />

      <div className="mx-auto max-w-5xl px-6 py-10">
        <Link
          href="/formations"
          className="mb-6 inline-flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Toutes les formations
        </Link>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-8">
            <header>
              {training.training_categories?.label && (
                <p className="mb-2 font-medium text-primary text-sm uppercase tracking-wider">
                  {training.training_categories.label}
                </p>
              )}
              <h1 className="font-(family-name:--font-heading) font-bold text-3xl text-foreground md:text-4xl">
                {training.title}
              </h1>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground text-sm">
                <li className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {training.location_type === "remote"
                    ? "À distance"
                    : training.city || "Lieu communiqué par le centre"}
                  {training.location_type === "hybrid" && ` · ${locationLabel("hybrid")}`}
                </li>
                {training.duration_hours && (
                  <li className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    {Number(training.duration_hours).toLocaleString("fr-FR")} heures
                  </li>
                )}
                {training.price_cents != null && (
                  <li className="font-semibold text-foreground">{formatPrice(training.price_cents)}</li>
                )}
              </ul>
            </header>

            {training.description && (
              <section aria-labelledby="description-heading">
                <h2 id="description-heading" className="mb-3 font-semibold text-foreground text-lg">
                  Présentation
                </h2>
                <p className="whitespace-pre-line text-muted-foreground text-sm leading-7">{training.description}</p>
              </section>
            )}

            {training.prerequisites && (
              <section aria-labelledby="prerequisites-heading">
                <h2 id="prerequisites-heading" className="mb-3 font-semibold text-foreground text-lg">
                  Prérequis
                </h2>
                <p className="whitespace-pre-line text-muted-foreground text-sm leading-7">{training.prerequisites}</p>
              </section>
            )}

            <section aria-labelledby="sessions-heading">
              <h2 id="sessions-heading" className="mb-3 font-semibold text-foreground text-lg">
                Sessions ouvertes
              </h2>
              {training.openSessions.length > 0 ? (
                <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
                  {training.openSessions.map((s) => {
                    const left = seatsLeft(s);
                    return (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div>
                          <p className="flex items-center gap-2 font-medium text-foreground">
                            <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            {formatSessionDates(s.start_date, s.end_date)}
                          </p>
                          {s.schedule_details && (
                            <p className="mt-1 text-muted-foreground text-xs">{s.schedule_details}</p>
                          )}
                          {s.registration_deadline && (
                            <p className="mt-1 text-muted-foreground text-xs">
                              Inscriptions jusqu&apos;au {formatSessionDates(s.registration_deadline)}
                            </p>
                          )}
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs ${
                            left <= 3
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {left === 1 ? "Dernière place" : `${left} places restantes`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-2xl border border-border border-dashed px-5 py-6 text-muted-foreground text-sm">
                  Aucune session ouverte à la réservation pour le moment.
                </p>
              )}
            </section>

            {funding.length > 0 && (
              <section aria-labelledby="funding-heading">
                <h2 id="funding-heading" className="mb-3 font-semibold text-foreground text-lg">
                  Financements acceptés
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {funding.map((f) => (
                    <li key={f.code} className="rounded-full bg-muted px-3 py-1 text-muted-foreground text-sm">
                      {f.label}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <div className="space-y-4 rounded-2xl border border-primary/30 bg-card p-6">
              <h2 className="font-semibold text-foreground">Réserver une session</h2>
              <p className="text-muted-foreground text-sm leading-6">
                La réservation se fait gratuitement dans l&apos;app WeSafe. Le centre confirme votre place, puis vous
                réglez directement auprès de lui.
              </p>
              <AppStoreBadges height={40} />
            </div>

            {center && (
              <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
                <p className="text-muted-foreground text-xs uppercase tracking-wider">Centre de formation</p>
                <Link
                  href={`/centres/${training.center_id}`}
                  className="flex items-center gap-2 font-semibold text-foreground hover:underline"
                >
                  <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {center.name}
                  {hasVerifiedBadge(center.subscription_status) && (
                    <BadgeCheck className="h-4 w-4 text-primary" aria-label="Centre vérifié" />
                  )}
                </Link>
                {address && <p className="text-muted-foreground text-sm">{address}</p>}
                <ul className="space-y-2 text-sm">
                  {center.phone && (
                    <li className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      <a href={`tel:${center.phone}`} className="hover:text-foreground">
                        {center.phone}
                      </a>
                    </li>
                  )}
                  {center.email && (
                    <li className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <a href={`mailto:${center.email}`} className="break-all hover:text-foreground">
                        {center.email}
                      </a>
                    </li>
                  )}
                  {center.website && (
                    <li className="flex items-center gap-2 text-muted-foreground">
                      <Globe className="h-4 w-4" aria-hidden="true" />
                      <a
                        href={websiteHref(center.website)}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="break-all hover:text-foreground"
                      >
                        {center.website.replace(/^https?:\/\//, "")}
                      </a>
                    </li>
                  )}
                </ul>
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href={`/centres/${training.center_id}`}>Voir le centre</Link>
                </Button>
              </div>
            )}

            <p className="flex gap-2 text-muted-foreground text-xs leading-5">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Prix indicatif communiqué par le centre. WeSafe vérifie les documents légaux des centres et les
              qualifications des formateurs assignés avant toute publication.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
