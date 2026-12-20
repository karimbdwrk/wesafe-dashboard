// Même image que l'Open Graph (carte « summary_large_image »).
// Les champs de configuration sont redéclarés : Next.js les lit dans le fichier lui-même.
export { default, generateStaticParams } from "./opengraph-image";

export const alt = "Article du blog WeSafe";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;
