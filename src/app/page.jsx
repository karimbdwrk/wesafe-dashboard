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
import { TrainingSection } from "@/components/training-section";
import { TrustSection } from "@/components/trust-section";

// import { StatsSection } from "@/components/stats-section"; // désactivé : chiffres faux/trop faibles, à rétablir plus tard

// Prochaines sessions de formation (section Formation) : rafraîchies toutes les heures
export const revalidate = 3600;

const TITLE = "WeSafe - Recrutement et formation en sécurité privée";
const DESCRIPTION =
  "Offres d'emploi et missions Last Minute pour les agents de sécurité, recrutement d'agents vérifiés avec contrats signés en ligne, formations SSIAP, APS et SST près de chez vous.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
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
