import type { Metadata } from "next";

import { excerpt } from "@/lib/seo/text";

/**
 * Image de partage par défaut (liens sur les réseaux, messageries…), 1200 × 630.
 * À mettre dans chaque bloc `openGraph` : Next.js remplace le bloc du layout
 * racine par celui de la page, sans fusionner les images.
 */
export const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "WeSafe : recrutement et formation en sécurité privée",
};

export const SITE_NAME = "WeSafe";
const TITLE_SUFFIX = ` | ${SITE_NAME}`;
const DESCRIPTION_MAX = 160;

type PageMetadataInput = {
  /** Titre de la page ; complété par « | WeSafe » (modèle du layout racine) sauf si `absolute`. */
  title: string;
  /** Titre affiché tel quel (il contient déjà la marque, ou serait trop long avec le suffixe). */
  absolute?: boolean;
  /** Texte libre : espaces normalisés, coupé sur un mot sous 160 caractères. */
  description: string;
  /** Chemin canonique (« /jobs/… »), aussi utilisé comme URL Open Graph. */
  path: string;
  /** Image propre (logo, couverture) ; sinon l'image de partage par défaut. */
  image?: string | null;
  /** Logo carré plutôt qu'une image 1200 × 630 : petite carte Twitter. */
  squareImage?: boolean;
  type?: "website" | "article";
  noindex?: boolean;
  /** Champs Open Graph propres aux articles (publishedTime, modifiedTime, authors…). */
  openGraph?: Record<string, unknown>;
};

/** Métadonnées d'une page publique : title, description, canonical, robots, Open Graph, Twitter. */
export function pageMetadata({
  title,
  absolute = false,
  description,
  path,
  image,
  squareImage = false,
  type = "website",
  noindex = false,
  openGraph,
}: PageMetadataInput): Metadata {
  const cleanTitle = title.replace(/\s+/g, " ").trim();
  const fullTitle = absolute ? cleanTitle : `${cleanTitle}${TITLE_SUFFIX}`;
  const desc = excerpt(description, DESCRIPTION_MAX);
  const images = image ? [{ url: image }] : [OG_IMAGE];

  return {
    title: absolute ? { absolute: cleanTitle } : cleanTitle,
    description: desc,
    alternates: { canonical: path },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: fullTitle,
      description: desc,
      url: path,
      siteName: SITE_NAME,
      locale: "fr_FR",
      type,
      images,
      ...openGraph,
    },
    twitter: {
      card: image && squareImage ? "summary" : "summary_large_image",
      title: fullTitle,
      description: desc,
      images: images.map((i) => i.url),
    },
  };
}
