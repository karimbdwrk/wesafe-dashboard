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

export const SITE_URL = "https://wesafeapp.fr";
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const MOBILE_APP_ID = `${SITE_URL}/#app`;

/** Référence vers l'organisation (publisher, hiringOrganization du site, auteur d'article…). */
export const ORGANIZATION_REF = { "@id": ORGANIZATION_ID };

type Node = Record<string, unknown>;

// TODO(seo) : ajouter la page LinkedIn de WeSafe à sameAs dès qu'elle existe.
export const SAME_AS = [APPSTORE_URL, PLAYSTORE_URL];

/** WeSafe, édité par AIZEN SECURITY (mêmes informations que les mentions légales). */
export function organization(): Node {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: "WeSafe",
    alternateName: "WeSafe Recruitment",
    legalName: "AIZEN SECURITY",
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/wesafe-recruitment-logo.svg`,
    },
    description: "Plateforme de recrutement et de formation dédiée au secteur de la sécurité privée.",
    email: "contact@wesafeapp.fr",
    telephone: "+33756944060",
    address: {
      "@type": "PostalAddress",
      streetAddress: "94 Avenue Paul Vaillant Couturier",
      postalCode: "94400",
      addressLocality: "Vitry-sur-Seine",
      addressCountry: "FR",
    },
    identifier: {
      "@type": "PropertyValue",
      propertyID: "SIRET",
      value: "98456608300015",
    },
    vatID: "FR52984566083",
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
