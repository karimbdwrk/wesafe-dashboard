import { JsonLd } from "@/components/seo/json-ld";
import { FAQ } from "@/lib/pricing-data";
import { OG_IMAGE } from "@/lib/seo";
import { faqPage } from "@/lib/seo/jsonld";

import { PricingPage } from "./_components/pricing-page";

const TITLE = "Tarifs";
const DESCRIPTION =
  "Des formules simples et transparentes pour les entreprises de sécurité privée et les centres de formation. Les candidats accèdent à toutes les fonctionnalités gratuitement, sans conditions.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/tarifs" },
  openGraph: {
    images: [OG_IMAGE],
    title: TITLE,
    description: DESCRIPTION,
    url: "/tarifs",
    siteName: "WeSafe",
    locale: "fr_FR",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function TarifsPage() {
  return (
    <>
      <JsonLd data={faqPage(FAQ)} />
      <PricingPage />
    </>
  );
}
