import { cache } from "react";

import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowLeft, BadgeCheck, Building2, Globe, GraduationCap, Mail, MapPin, Phone } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { PublicTrainingCard } from "@/components/trainings/public-training-card";
import { OG_IMAGE } from "@/lib/seo";
import { hasRealDescription, schemaEmail, schemaPhone, seoDescription } from "@/lib/seo/text";
import {
  excerpt,
  fetchPublicCategories,
  fetchPublicCenter,
  fetchPublicTrainings,
  formatAddress,
  hasVerifiedBadge,
  PUBLIC_SITE_URL,
  websiteHref,
} from "@/lib/training/public";

const getCenter = cache(fetchPublicCenter);

export async function generateMetadata({ params }) {
  const { id } = await params;
  const center = await getCenter(id);
  if (!center) return { title: "Centre introuvable", robots: { index: false } };

  const title = `${center.name}${center.city ? ` — centre de formation à ${center.city}` : " — centre de formation"}`;
  const description = seoDescription(
    center.description,
    `Formations en sécurité privée proposées par ${center.name}${center.city ? ` à ${center.city}` : ""}, centre vérifié par WeSafe. Réservez votre session dans l'app.`,
  );

  return {
    title,
    description,
    alternates: { canonical: `/centres/${id}` },
    // Fiche sans vraie présentation (vide, lorem ipsum…) : pas d'indexation tant qu'elle n'est pas complétée
    ...(hasRealDescription(center.description) ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url: `/centres/${id}`,
      siteName: "WeSafe",
      locale: "fr_FR",
      type: "website",
      images: center.logo_url ? [{ url: center.logo_url }] : [OG_IMAGE],
    },
    twitter: { card: "summary", title, description },
  };
}

export default async function CentrePage({ params }) {
  const { id } = await params;
  const center = await getCenter(id);
  if (!center) notFound();

  const [trainings, categories] = await Promise.all([fetchPublicTrainings({ centerId: id }), fetchPublicCategories()]);
  const labelOf = Object.fromEntries(categories.map((c) => [c.code, c.label]));
  const address = formatAddress(center);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: center.name,
    description: hasRealDescription(center.description) ? excerpt(center.description, 500) : undefined,
    url: `${PUBLIC_SITE_URL}/centres/${id}`,
    sameAs: center.website ? [websiteHref(center.website)] : undefined,
    logo: center.logo_url ?? undefined,
    // Contacts vérifiables seulement : numéro français valide, e-mail du domaine du site web
    telephone: schemaPhone(center.phone),
    email: schemaEmail(center.email, center.website),
    address: center.city
      ? {
          "@type": "PostalAddress",
          streetAddress: center.street ?? undefined,
          postalCode: center.postcode ?? undefined,
          addressLocality: center.city,
          addressCountry: "FR",
        }
      : undefined,
  };

  return (
    <div className="mt-16 min-h-screen bg-background">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD généré à partir de données publiées, pas de HTML injecté
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      <div className="mx-auto max-w-5xl px-6 py-10">
        <Link
          href="/formations"
          className="mb-6 inline-flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Toutes les formations
        </Link>

        <header className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-8 md:flex-row md:items-start">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-primary/10">
            {center.logo_url ? (
              // biome-ignore lint/performance/noImgElement: logo hébergé sur Supabase Storage, domaine non déclaré pour next/image
              <img src={center.logo_url} alt={`Logo de ${center.name}`} className="h-full w-full object-cover" />
            ) : (
              <Building2 className="h-9 w-9 text-primary" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-muted-foreground text-xs uppercase tracking-wider">Centre de formation</p>
            <h1 className="flex flex-wrap items-center gap-2 font-(family-name:--font-heading) font-bold text-3xl text-foreground">
              {center.name}
              {hasVerifiedBadge(center.subscription_status) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary text-xs">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Centre vérifié
                </span>
              )}
            </h1>
            {center.description && (
              <p className="whitespace-pre-line text-muted-foreground text-sm leading-7">{center.description}</p>
            )}
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground text-sm">
              {address && (
                <li className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {address}
                </li>
              )}
              {center.phone && (
                <li className="flex items-center gap-1.5">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <a href={`tel:${center.phone}`} className="hover:text-foreground">
                    {center.phone}
                  </a>
                </li>
              )}
              {center.email && (
                <li className="flex items-center gap-1.5">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <a href={`mailto:${center.email}`} className="hover:text-foreground">
                    {center.email}
                  </a>
                </li>
              )}
              {center.website && (
                <li className="flex items-center gap-1.5">
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  <a
                    href={websiteHref(center.website)}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="hover:text-foreground"
                  >
                    {center.website.replace(/^https?:\/\//, "")}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </header>

        <section aria-labelledby="trainings-heading" className="mt-10">
          <h2 id="trainings-heading" className="mb-5 font-semibold text-foreground text-xl">
            Formations proposées
          </h2>
          {trainings.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {trainings.map((t) => (
                <PublicTrainingCard
                  key={t.id}
                  training={t}
                  categoryLabel={labelOf[t.category_code]}
                  showCenter={false}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-border border-dashed bg-card px-6 py-12 text-center">
              <GraduationCap className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
              <p className="text-muted-foreground text-sm">Ce centre n&apos;a pas de session ouverte pour le moment.</p>
            </div>
          )}
        </section>

        <section className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold text-foreground">Réservez dans l&apos;app WeSafe</h2>
            <p className="mt-1 text-muted-foreground text-sm">
              Réservation gratuite, règlement directement auprès du centre.
            </p>
          </div>
          <AppStoreBadges height={40} />
        </section>
      </div>
    </div>
  );
}
