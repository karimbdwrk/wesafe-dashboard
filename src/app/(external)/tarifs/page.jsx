import { FAQ } from "@/lib/pricing-data";
import { OG_IMAGE } from "@/lib/seo";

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

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
};

export default function TarifsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD statique, aucune donnée utilisateur
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />
      <PricingPage />
    </>
  );
}
