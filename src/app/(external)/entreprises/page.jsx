import Link from "next/link";

import { countLabel, OrgDirectory } from "@/components/directory/org-directory";
import { JsonLd } from "@/components/seo/json-ld";
import { getPublicCompanies } from "@/lib/companies-server";
import { hasVerifiedBadge } from "@/lib/company-plans";
import { getPublishedJobs } from "@/lib/jobs-server";
import { companyPath } from "@/lib/public-paths";
import { pageMetadata } from "@/lib/seo";
import { itemList } from "@/lib/seo/jsonld";

/** Annuaire des entreprises de sécurité validées, celles qui recrutent en tête. */
export const revalidate = 3600;

const TITLE = "Entreprises de sécurité privée qui recrutent";
const DESCRIPTION =
  "Les entreprises de sécurité privée validées par WeSafe et leurs offres d'emploi en cours : agents de sécurité, SSIAP, cynophiles, missions Last Minute.";

async function getDirectory() {
  const [companies, jobs] = await Promise.all([getPublicCompanies(), getPublishedJobs()]);
  const offers = new Map();
  for (const job of jobs) offers.set(job.company_id, (offers.get(job.company_id) ?? 0) + 1);
  return companies
    .map((c) => ({ ...c, offers: offers.get(c.id) ?? 0 }))
    .sort((a, b) => b.offers - a.offers || a.name.localeCompare(b.name, "fr"));
}

export async function generateMetadata() {
  const companies = await getDirectory();
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/entreprises",
    noindex: companies.length === 0,
  });
}

export default async function EntreprisesPage() {
  const companies = await getDirectory();
  const hiring = companies.filter((c) => c.offers > 0);
  const totalOffers = hiring.reduce((n, c) => n + c.offers, 0);

  const items = companies.map((c) => ({
    href: companyPath(c),
    name: c.name,
    logo_url: c.logo_url,
    place: [c.postcode, c.city].filter(Boolean).join(" "),
    verified: hasVerifiedBadge(c.subscription_status),
    count: c.offers,
    countLabel: countLabel(c.offers, "offre", "offres", "Aucune offre"),
  }));

  const intro =
    companies.length === 0
      ? "Les entreprises de sécurité validées par WeSafe apparaîtront ici avec leurs offres d'emploi."
      : `${countLabel(companies.length, "entreprise de sécurité validée", "entreprises de sécurité validées", "")} par WeSafe${
          totalOffers
            ? `, dont ${hiring.length} qui recrute${hiring.length > 1 ? "nt" : ""} en ce moment (${countLabel(totalOffers, "offre", "offres", "")} en ligne)`
            : ""
        }. Chaque entreprise est vérifiée (K-BIS, informations légales) avant de pouvoir publier.`;

  return (
    <>
      {items.length > 0 && (
        <JsonLd
          data={itemList(
            items.map((i) => ({ path: i.href, name: i.name })),
            TITLE,
          )}
        />
      )}
      <OrgDirectory
        crumbs={[
          { name: "Accueil", path: "/" },
          { name: "Entreprises", path: "/entreprises" },
        ]}
        eyebrow="Entreprises"
        title={TITLE}
        intro={intro}
        items={items}
        empty="Aucune entreprise n'est encore référencée."
      >
        <p className="mt-8 text-[0.9375rem] text-muted-foreground">
          Toutes les offres sont aussi sur la page{" "}
          <Link href="/jobs" className="font-medium text-primary underline-offset-2 hover:underline">
            Offres d&apos;emploi
          </Link>
          . Vous recrutez ?{" "}
          <Link href="/auth/register?role=pro" className="font-medium text-primary underline-offset-2 hover:underline">
            Inscrivez votre entreprise
          </Link>
          .
        </p>
      </OrgDirectory>
    </>
  );
}
