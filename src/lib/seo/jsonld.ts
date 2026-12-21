/**
 * Données structurées (JSON-LD) partagées par le site public.
 *
 * L'organisation est décrite une seule fois, avec un @id stable : chaque page
 * publique la publie en entier (layout public, accueil) et les autres schémas
 * (JobPosting, Article, MobileApplication…) y renvoient par `{ "@id": … }`.
 * Google ne résout les @id qu'à l'intérieur d'une même page : la référence
 * seule ne suffit pas, d'où la présence de l'objet complet sur chaque page.
 */
import { APPSTORE_URL, PLAYSTORE_URL } from "@/lib/app-links";
import { companyPath, isPublicCompany } from "@/lib/public-paths";
import { PUBLISHER } from "@/lib/publisher";

export const SITE_URL = "https://wesafeapp.fr";
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const MOBILE_APP_ID = `${SITE_URL}/#app`;

/** Référence vers l'organisation (publisher, hiringOrganization du site, auteur d'article…). */
export const ORGANIZATION_REF = { "@id": ORGANIZATION_ID };

type Node = Record<string, unknown>;

// TODO(seo) : ajouter la page LinkedIn de WeSafe à sameAs dès qu'elle existe.
export const SAME_AS = [APPSTORE_URL, PLAYSTORE_URL];

/** WeSafe, édité par AIZEN SECURITY (src/lib/publisher.js, mêmes informations que les mentions légales). */
export function organization(): Node {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: "WeSafe",
    alternateName: "WeSafe Recruitment",
    legalName: PUBLISHER.legalName,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/wesafe-recruitment-logo.svg`,
    },
    description: "Plateforme de recrutement et de formation dédiée au secteur de la sécurité privée.",
    email: PUBLISHER.email,
    telephone: PUBLISHER.phone,
    // Ville seulement : le siège est un domicile privé, l'adresse complète reste dans les pages légales
    address: {
      "@type": "PostalAddress",
      addressLocality: PUBLISHER.city,
      addressCountry: PUBLISHER.country,
    },
    identifier: {
      "@type": "PropertyValue",
      propertyID: "SIRET",
      value: PUBLISHER.siret,
    },
    vatID: PUBLISHER.vatId,
    sameAs: SAME_AS,
  };
}

export function website(): Node {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: "WeSafe",
    alternateName: "WeSafe Recruitment",
    inLanguage: "fr-FR",
    publisher: ORGANIZATION_REF,
  };
}

export function mobileApplication(): Node {
  return {
    "@type": "MobileApplication",
    "@id": MOBILE_APP_ID,
    name: "WeSafe",
    alternateName: "WeSafe Recruitment",
    operatingSystem: "iOS, Android",
    applicationCategory: "BusinessApplication",
    inLanguage: "fr-FR",
    installUrl: [APPSTORE_URL, PLAYSTORE_URL],
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    publisher: ORGANIZATION_REF,
  };
}

/** FAQPage à partir des questions affichées sur la page (même source que le composant). */
export function faqPage(items: readonly { q: string; a: string }[]): Node {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/* ─── Offres d'emploi ─── */

// biome-ignore lint/suspicious/noExplicitAny: ligne `jobs` brute (schéma partagé avec l'app, non typé)
type JobRow = Record<string, any>;

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Champ JSON (tableau) ou texte libre → tableau de chaînes (comme `parseList` de job-detail). */
function listOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
  } catch {
    /* texte libre */
  }
  return [value.trim()];
}

/** Description HTML (Google l'accepte et la préfère) : texte, missions, profil recherché. */
function jobDescriptionHtml(job: JobRow): string {
  const parts: string[] = [];
  const text = String(job.description ?? "").trim();
  if (text) {
    for (const para of text.split(/\n{2,}/)) parts.push(`<p>${escapeHtml(para.trim()).replace(/\n/g, "<br>")}</p>`);
  }
  const section = (title: string, items: string[]) => {
    if (items.length === 0) return;
    parts.push(`<p><strong>${title}</strong></p><ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`);
  };
  section("Missions", listOf(job.missions));
  section("Profil recherché", listOf(job.searched_profile));
  return parts.join("") || `<p>${escapeHtml(String(job.title ?? "").trim())}</p>`;
}

/** Temps plein / partiel, et CDD = TEMPORARY (valeurs Google for Jobs). */
function employmentType(job: JobRow): string[] | undefined {
  const time = job.work_time === "parttime" ? "PART_TIME" : job.work_time === "fulltime" ? "FULL_TIME" : null;
  if (job.contract_type === "cdd") return time ? ["TEMPORARY", time] : ["TEMPORARY"];
  if (job.contract_type === "cdi") return [time ?? "FULL_TIME"];
  return time ? [time] : undefined;
}

const num = (v: unknown) => (typeof v === "number" ? v : Number(v)) || undefined;

/** Salaire saisi sur l'offre → MonetaryAmount ; « selon profil » ou montant absent : rien. */
function baseSalary(job: JobRow): Node | undefined {
  const amount = (unitText: string, value: Node) => ({
    "@type": "MonetaryAmount",
    currency: "EUR",
    value: { "@type": "QuantitativeValue", unitText, ...value },
  });
  const range = (unitText: string, min: unknown, max: unknown) =>
    num(min) && num(max) ? amount(unitText, { minValue: num(min), maxValue: num(max) }) : undefined;
  const fixed = (unitText: string, value: unknown) =>
    num(value) ? amount(unitText, { value: num(value) }) : undefined;

  switch (job.salary_type) {
    case "hourly":
      return fixed("HOUR", job.salary_hourly);
    case "monthly_fixed":
      return fixed("MONTH", job.salary_monthly_fixed);
    case "annual_fixed":
      return fixed("YEAR", job.salary_annual_fixed);
    case "monthly_range":
      return range("MONTH", job.salary_monthly_min, job.salary_monthly_max);
    case "annual_range":
      return range("YEAR", job.salary_annual_min, job.salary_annual_max);
    default:
      return undefined;
  }
}

/**
 * JobPosting d'une offre encore valable (`validThrough` : `jobValidThrough`,
 * src/lib/job-validity.js). Une offre expirée ne doit pas être décrite.
 */
export function jobPosting(job: JobRow, validThrough: string | null): Node {
  const company = (Array.isArray(job.companies) ? job.companies[0] : job.companies) ?? null;
  const url = `${SITE_URL}/jobs/${job.id}`;
  const latitude = num(job.latitude);
  const longitude = num(job.longitude);
  const hasPlace = job.city || job.postcode || job.region;

  return {
    "@type": "JobPosting",
    "@id": `${url}#job`,
    url,
    title: String(job.title ?? "").trim(),
    description: jobDescriptionHtml(job),
    identifier: {
      "@type": "PropertyValue",
      name: company?.name ?? "WeSafe",
      value: job.id,
    },
    datePosted: job.created_at ?? undefined,
    validThrough: validThrough ?? undefined,
    employmentType: employmentType(job),
    directApply: true,
    hiringOrganization: {
      "@type": "Organization",
      name: company?.name ?? "WeSafe",
      logo: company?.logo_url ?? undefined,
      // Fiche publique : entreprises validées seulement
      sameAs:
        job.company_id && isPublicCompany(company)
          ? `${SITE_URL}${companyPath({ id: job.company_id, name: company.name })}`
          : undefined,
    },
    jobLocation: hasPlace
      ? {
          "@type": "Place",
          address: {
            "@type": "PostalAddress",
            addressLocality: job.city ?? undefined,
            postalCode: job.postcode ?? undefined,
            addressRegion: job.region ?? undefined,
            addressCountry: "FR",
          },
          geo: latitude && longitude ? { "@type": "GeoCoordinates", latitude, longitude } : undefined,
        }
      : undefined,
    baseSalary: baseSalary(job),
    industry: "Sécurité privée",
    inLanguage: "fr-FR",
  };
}

/* ─── Fil d'Ariane et articles ─── */

export type Crumb = { name: string; path: string };

/** BreadcrumbList, mêmes étapes que le fil d'Ariane affiché (`<Breadcrumbs>`). */
export function breadcrumbList(crumbs: readonly Crumb[]): Node {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: `${SITE_URL}${crumb.path === "/" ? "" : crumb.path}`,
    })),
  };
}

/** Signature collective (« Équipe WeSafe ») ou absente : l'organisation ; sinon la personne. */
const isTeamAuthor = (author: unknown) => !String(author ?? "").trim() || /wesafe/i.test(String(author));

/**
 * Article du blog. `dateModified` : `updated_at` s'il existe, sinon la date de
 * publication (la table `articles` n'a pas encore de date de modification).
 */
// biome-ignore lint/suspicious/noExplicitAny: ligne `articles` brute
export function blogArticle(article: Record<string, any>): Node {
  const url = `${SITE_URL}/blog/${article.slug}`;
  const published = article.published_at ?? undefined;
  return {
    "@type": "Article",
    "@id": `${url}#article`,
    headline: String(article.title ?? "").trim(),
    description: article.excerpt ?? undefined,
    image: article.cover_image ?? undefined,
    author: isTeamAuthor(article.author)
      ? ORGANIZATION_REF
      : { "@type": "Person", name: String(article.author).trim() },
    publisher: ORGANIZATION_REF,
    datePublished: published,
    dateModified: article.updated_at ?? published,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    articleSection: article.category ?? undefined,
    inLanguage: "fr-FR",
  };
}

/** Liste de fiches (offres d'une entreprise, annuaire, page d'atterrissage) : URL + nom. */
export function itemList(items: readonly { path: string; name: string }[], name?: string): Node {
  return {
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${SITE_URL}${item.path}`,
      name: item.name,
    })),
  };
}

/** Page de liste (page d'atterrissage des offres) : CollectionPage dont la liste est l'objet principal. */
export function collectionPage({
  path,
  name,
  description,
  items,
}: {
  path: string;
  name: string;
  description: string;
  items: readonly { path: string; name: string }[];
}): Node {
  return {
    "@type": "CollectionPage",
    "@id": `${SITE_URL}${path}`,
    url: `${SITE_URL}${path}`,
    name,
    description,
    inLanguage: "fr-FR",
    isPartOf: { "@id": WEBSITE_ID },
    ...(items.length ? { mainEntity: itemList(items, name) } : {}),
  };
}

/** Un ou plusieurs nœuds → document JSON-LD (un objet seul, ou un @graph). */
export function jsonLdDocument(...nodes: Node[]): Node {
  const list = nodes.filter(Boolean);
  return list.length === 1
    ? { "@context": "https://schema.org", ...list[0] }
    : { "@context": "https://schema.org", "@graph": list };
}

/** Sérialisation sûre dans une balise <script> (pas de « </script> » possible). */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
