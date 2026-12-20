import { JsonLd } from "@/components/seo/json-ld";
import { FAQ } from "@/lib/pricing-data";
import { pageMetadata } from "@/lib/seo";
import { faqPage } from "@/lib/seo/jsonld";

import { PricingPage } from "./_components/pricing-page";

const TITLE = "Tarifs WeSafe : formules entreprises de sécurité et centres de formation";
const DESCRIPTION =
  "Des formules simples et transparentes pour les entreprises de sécurité privée et les centres de formation. Gratuit pour les candidats, sans conditions.";

export const metadata = pageMetadata({ title: TITLE, absolute: true, description: DESCRIPTION, path: "/tarifs" });

export default function TarifsPage() {
  return (
    <>
      <JsonLd data={faqPage(FAQ)} />
      <PricingPage />
    </>
  );
}
