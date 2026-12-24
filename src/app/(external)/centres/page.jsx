import Link from "next/link";

import { countLabel, OrgDirectory } from "@/components/directory/org-directory";
import { JsonLd } from "@/components/seo/json-ld";
import { hasVerifiedBadge } from "@/lib/company-plans";
import { centerPath } from "@/lib/public-paths";
import { pageMetadata } from "@/lib/seo";
import { itemList } from "@/lib/seo/jsonld";
import { fetchPublicCenters, fetchPublicTrainings } from "@/lib/training/public";

/** Annuaire des centres de formation vérifiés, ceux qui ont des sessions ouvertes en tête. */
export const revalidate = 3600;

const TITLE = "Centres de formation en sécurité privée";
const DESCRIPTION =
  "Les centres de formation vérifiés par WeSafe et leurs formations ouvertes : TFP APS, SSIAP, SST, MAC, cynophile. Réservation gratuite sur le site ou dans l'app.";

async function getDirectory() {
  const [centers, trainings] = await Promise.all([fetchPublicCenters(), fetchPublicTrainings()]);
  const open = new Map();
  for (const t of trainings) open.set(t.center_id, (open.get(t.center_id) ?? 0) + 1);
  return centers
    .map((c) => ({ ...c, trainings: open.get(c.id) ?? 0 }))
    .sort((a, b) => b.trainings - a.trainings || a.name.localeCompare(b.name, "fr"));
}

export async function generateMetadata() {
  const centers = await getDirectory();
  return pageMetadata({ title: TITLE, description: DESCRIPTION, path: "/centres", noindex: centers.length === 0 });
}

export default async function CentresPage() {
  const centers = await getDirectory();
  const withSessions = centers.filter((c) => c.trainings > 0);

  const items = centers.map((c) => ({
    href: centerPath(c),
    name: c.name,
    logo_url: c.logo_url,
    place: [c.postcode, c.city].filter(Boolean).join(" "),
    verified: hasVerifiedBadge(c.subscription_status),
    count: c.trainings,
    countLabel: countLabel(c.trainings, "formation", "formations", "Aucune session"),
  }));

  const intro =
    centers.length === 0
      ? "Les centres de formation vérifiés par WeSafe apparaîtront ici avec leurs formations et leurs prochaines sessions."
      : `${countLabel(centers.length, "centre de formation vérifié", "centres de formation vérifiés", "")} par WeSafe (SIRET, numéro de déclaration d'activité, documents légaux)${
          withSessions.length ? `, dont ${withSessions.length} avec des sessions ouvertes` : ""
        }.`;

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
          { name: "Centres de formation", path: "/centres" },
        ]}
        eyebrow="Centres de formation"
        title={TITLE}
        intro={intro}
        items={items}
        empty="Aucun centre de formation n'est encore référencé."
      >
        <p className="mt-8 text-[0.9375rem] text-muted-foreground">
          Toutes les sessions sont aussi sur la page{" "}
          <Link href="/formations" className="font-medium text-primary underline-offset-2 hover:underline">
            Formations
          </Link>
          . Vous êtes un centre ?{" "}
          <Link
            href="/auth/register?role=center"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Référencez vos formations
          </Link>
          .
        </p>
      </OrgDirectory>
    </>
  );
}
