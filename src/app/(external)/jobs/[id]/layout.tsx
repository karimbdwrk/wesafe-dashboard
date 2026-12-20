import type { Metadata } from "next";

import { getLocation } from "@/components/job-card";
import { JsonLd } from "@/components/seo/json-ld";
import { isJobExpired, jobValidThrough } from "@/lib/job-validity";
import { getPublicJob } from "@/lib/jobs-server";
import { OG_IMAGE } from "@/lib/seo";
import { jobPosting } from "@/lib/seo/jsonld";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

function getCompany(job: { companies: unknown }): { name?: string; logo_url?: string } | null {
  const raw = job.companies;
  return Array.isArray(raw) ? (raw[0] ?? null) : ((raw as { name?: string; logo_url?: string } | null) ?? null);
}

const getJob = (id: string) => getPublicJob(id);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const job = await getJob(id);

  if (!job) {
    return { title: "Offre introuvable" };
  }

  const company = getCompany(job);
  const companyName = company?.name ?? "une entreprise partenaire";
  const location = getLocation(job);
  const title = `${job.title.trim()}${location ? ` - ${location}` : ""}`;
  const description = job.description?.trim()
    ? job.description.trim().slice(0, 160)
    : `Offre d'emploi ${job.title} chez ${companyName}, publiée sur WeSafe.`;

  return {
    title,
    description,
    alternates: { canonical: `/jobs/${id}` },
    // Offre expirée : lisible par lien direct, mais retirée de l'index
    ...(isJobExpired(job) ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description,
      url: `/jobs/${id}`,
      siteName: "WeSafe",
      locale: "fr_FR",
      type: "website",
      images: company?.logo_url ? [{ url: company.logo_url }] : [OG_IMAGE],
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function JobLayout({ children, params }: Props) {
  const { id } = await params;
  const job = await getJob(id);

  // Pas de JobPosting pour une offre expirée (Google la signalerait comme périmée)
  if (!job || isJobExpired(job)) return children;

  return (
    <>
      <JsonLd data={jobPosting(job, jobValidThrough(job))} />
      {children}
    </>
  );
}
