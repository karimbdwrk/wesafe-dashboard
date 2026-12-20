import { cache } from "react";

import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowLeft, BadgeCheck, Briefcase, Building2, MapPin } from "lucide-react";

import { AppStoreBadges } from "@/components/app-store-badges";
import { hasVerifiedBadge } from "@/lib/company-plans";
import { OG_IMAGE } from "@/lib/seo";
import { excerpt, hasRealDescription, seoDescription } from "@/lib/seo/text";
import { supabase } from "@/lib/supabase/supabaseClient";
import { PUBLIC_SITE_URL } from "@/lib/training/public";

import { CompanyJobs } from "./_components/company-jobs";

/*
 * Page publique d'une entreprise (/entreprises/<id>) : présentation et offres
 * publiées. Pendant de l'écran companyprofile de l'app. Lecture avec la clé
 * anon : les offres d'une entreprise bloquée ou supprimée sont déjà masquées
 * en base (migration 20270103090000 de wesafe-app), la démo aussi.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HIDDEN_STATUSES = ["suspended", "deleted", "rejected"];

const getCompany = cache(async (id) => {
  if (!UUID.test(id ?? "")) return null;
  const { data, error } = await supabase
    .from("companies")
    .select("id, name, description, logo_url, city, postcode, subscription_status, company_status")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("[entreprises] fiche :", error.message);
    return null;
  }
  if (!data || HIDDEN_STATUSES.includes(data.company_status)) return null;
  return data;
});

async function getJobs(id) {
  const { data, error } = await supabase
    .from("jobs")
    .select("*, companies(name, logo_url, subscription_status)")
    .eq("company_id", id)
    .eq("status", "published")
    // Sans les Last Minute périmées (règle en base, migration 20270115090000 de l'app)
    .is("is_listed", true)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    console.error("[entreprises] offres :", error.message);
    return [];
  }
  return data ?? [];
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const company = await getCompany(id);
  if (!company) return { title: "Entreprise introuvable", robots: { index: false } };

  const title = `${company.name}${company.city ? ` — entreprise de sécurité à ${company.city}` : " — entreprise de sécurité"}`;
  const description = seoDescription(
    company.description,
    `Offres d'emploi en sécurité privée ${/^[aeiouyàâäéèêëîïôöûü]/i.test(company.name) ? "d'" : "de "}${company.name}${company.city ? ` à ${company.city}` : ""}, publiées sur WeSafe. Postulez dans l'app.`,
  );

  return {
    title,
    description,
    alternates: { canonical: `/entreprises/${id}` },
    // Fiche sans vraie présentation (vide, lorem ipsum…) : pas d'indexation tant qu'elle n'est pas complétée
    ...(hasRealDescription(company.description) ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url: `/entreprises/${id}`,
      siteName: "WeSafe",
      locale: "fr_FR",
      type: "website",
      images: company.logo_url ? [{ url: company.logo_url }] : [OG_IMAGE],
    },
    twitter: { card: "summary", title, description },
  };
}

export default async function EntreprisePage({ params }) {
  const { id } = await params;
  const company = await getCompany(id);
  if (!company) notFound();

  const jobs = await getJobs(id);
  const place = [company.postcode, company.city].filter(Boolean).join(" ");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: company.name,
    description: hasRealDescription(company.description) ? excerpt(company.description, 500) : undefined,
    url: `${PUBLIC_SITE_URL}/entreprises/${id}`,
    logo: company.logo_url ?? undefined,
    address: company.city
      ? {
          "@type": "PostalAddress",
          postalCode: company.postcode ?? undefined,
          addressLocality: company.city,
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
          href="/jobs"
          className="mb-6 inline-flex items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Toutes les offres
        </Link>

        <header className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-8 md:flex-row md:items-start">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-white">
            {company.logo_url ? (
              // biome-ignore lint/performance/noImgElement: logo hébergé sur Supabase Storage, domaine non déclaré pour next/image
              <img src={company.logo_url} alt={`Logo de ${company.name}`} className="h-full w-full object-cover" />
            ) : (
              <Building2 className="h-9 w-9 text-primary" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-muted-foreground text-xs uppercase tracking-wider">Entreprise de sécurité</p>
            <h1 className="flex flex-wrap items-center gap-2 font-(family-name:--font-heading) font-bold text-3xl text-foreground">
              {company.name}
              {hasVerifiedBadge(company.subscription_status) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary text-xs">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Entreprise vérifiée
                </span>
              )}
            </h1>
            {company.description && (
              <p className="whitespace-pre-line text-muted-foreground text-sm leading-7">{company.description}</p>
            )}
            {place && (
              <p className="flex items-center gap-1.5 text-muted-foreground text-sm">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {place}
              </p>
            )}
          </div>
        </header>

        <section aria-labelledby="jobs-heading" className="mt-10">
          <h2 id="jobs-heading" className="mb-5 font-semibold text-foreground text-xl">
            Offres en cours
            {jobs.length > 0 && <span className="ml-2 font-normal text-muted-foreground">{jobs.length}</span>}
          </h2>
          {jobs.length > 0 ? (
            <CompanyJobs jobs={jobs} />
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-border border-dashed bg-card px-6 py-12 text-center">
              <Briefcase className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
              <p className="text-muted-foreground text-sm">
                Cette entreprise n&apos;a pas d&apos;offre en ligne pour le moment.
              </p>
            </div>
          )}
        </section>

        <section className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold text-foreground">Postulez dans l&apos;app WeSafe</h2>
            <p className="mt-1 text-muted-foreground text-sm">
              Créez votre profil une fois, puis postulez en un geste et suivez vos candidatures.
            </p>
          </div>
          <AppStoreBadges height={40} />
        </section>
      </div>
    </div>
  );
}
