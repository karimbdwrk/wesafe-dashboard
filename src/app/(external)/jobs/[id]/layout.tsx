import type { Metadata } from "next";

import { JsonLd } from "@/components/seo/json-ld";
import { formatSalaryFr } from "@/constants/salary";
import { isJobExpired, jobValidThrough } from "@/lib/job-validity";
import { getPublicJob } from "@/lib/jobs-server";
import { pageMetadata } from "@/lib/seo";
import { jobPosting } from "@/lib/seo/jsonld";

type Props = {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
};

const CONTRACT: Record<string, string> = { cdi: "CDI", cdd: "CDD" };

type Job = {
  id: string;
  title: string;
  city?: string | null;
  contract_type?: string | null;
  companies?: unknown;
  [key: string]: unknown;
};

function getCompany(job: Job): { name?: string; logo_url?: string } | null {
  const raw = job.companies;
  return Array.isArray(raw) ? (raw[0] ?? null) : ((raw as { name?: string; logo_url?: string } | null) ?? null);
}

const clean = (text: unknown) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** « Agent SSIAP 1 en CDI à Paris | WeSafe » */
function jobTitle(job: Job) {
  const contract = CONTRACT[job.contract_type ?? ""];
  const city = clean(job.city);
  return `${clean(job.title)}${contract ? ` en ${contract}` : ""}${city ? ` à ${city}` : ""} | WeSafe`;
}

/**
 * « Aizen Security recrute un(e) Agent SSIAP 1 en CDI à Paris. Salaire : 13 €/h.
 * Postulez gratuitement avec l'app WeSafe. » — coupé proprement sous 160 caractères :
 * le salaire saute d'abord, puis la phrase d'appel.
 */
function jobDescription(job: Job) {
  const company = clean(getCompany(job)?.name) || "Une entreprise de sécurité";
  const contract = CONTRACT[job.contract_type ?? ""];
  const city = clean(job.city);
  const salary = formatSalaryFr(job);
  const lead = `${company} recrute un(e) ${clean(job.title)}${contract ? ` en ${contract}` : ""}${city ? ` à ${city}` : ""}.`;
  const pay = salary && salary !== "Selon profil" ? ` Salaire : ${salary}.` : "";
  const cta = " Postulez gratuitement avec l'app WeSafe.";
  for (const text of [lead + pay + cta, lead + cta, lead + pay, lead]) if (text.length <= 160) return text;
  return lead;
}

const getJob = (id: string) => getPublicJob(id) as Promise<Job | null>;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) return { title: "Offre introuvable" };

  return pageMetadata({
    title: jobTitle(job),
    absolute: true,
    description: jobDescription(job),
    path: `/jobs/${id}`,
    image: getCompany(job)?.logo_url,
    squareImage: true,
    // Offre expirée : lisible par lien direct, mais retirée de l'index
    noindex: isJobExpired(job),
  });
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
