import { CandidatesSection } from "@/components/candidates-section";
import { CompaniesSection } from "@/components/companies-section";
import { CtaSection } from "@/components/cta-section";
import { FaqSection } from "@/components/faq-section";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { HeroSection } from "@/components/hero-section";
import { LandingMotion } from "@/components/landing/motion/landing-motion";
import { OffersSection } from "@/components/offers-section";
import { PricingSection } from "@/components/pricing-section";
import { ProcessSection } from "@/components/process-section";
import { JsonLd } from "@/components/seo/json-ld";
import { TrainingSection } from "@/components/training-section";
import { TrustSection } from "@/components/trust-section";
import { HOME_FAQ } from "@/lib/pricing-data";
import { OG_IMAGE } from "@/lib/seo";
import { faqPage, mobileApplication, organization, website } from "@/lib/seo/jsonld";

// import { StatsSection } from "@/components/stats-section"; // désactivé : chiffres faux/trop faibles, à rétablir plus tard

const TITLE = "WeSafe - Recrutement et formation en sécurité privée";
const DESCRIPTION =
  "Offres d'emploi et missions Last Minute pour les agents de sécurité, recrutement d'agents vérifiés avec contrats signés en ligne, formations SSIAP, APS et SST près de chez vous.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    images: [OG_IMAGE],
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    siteName: "WeSafe",
    locale: "fr_FR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function Home() {
  return (
    <LandingMotion>
      {/* FAQPage : mêmes questions que la section FAQ affichée (HOME_FAQ) */}
      <JsonLd data={[organization(), website(), mobileApplication(), faqPage(HOME_FAQ)]} />
      <main className="min-h-screen bg-background">
        <Header />
        <HeroSection />
        <CandidatesSection />
        <CompaniesSection />
        <ProcessSection />
        <OffersSection />
        <TrainingSection />
        <TrustSection />
        <PricingSection />
        <FaqSection />
        <CtaSection />
        <Footer />
      </main>
    </LandingMotion>
  );
}
