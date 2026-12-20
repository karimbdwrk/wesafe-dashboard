import { ImageResponse } from "next/og";

import { getArticle, getPublishedArticles } from "@/lib/blog-server";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Image de partage propre à chaque article (1200 × 630) : catégorie + titre,
 * dans le style de l'image de partage du site (public/og-image.png).
 * Prioritaire sur `openGraph.images` des métadonnées ; reprise par twitter-image.
 */
export const alt = "Article du blog WeSafe";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

export async function generateStaticParams() {
  const articles = await getPublishedArticles();
  return articles.map((article: { slug: string }) => ({ slug: article.slug }));
}

const PRIMARY = "#6d5ef8";
const INK = "#0f1222";
const MUTED = "#5b6275";

const asset = (path: string) => readFile(join(process.cwd(), path));

/** Corps du titre selon sa longueur (3 lignes au plus). */
const titleSize = (title: string) => (title.length > 70 ? 58 : title.length > 48 ? 66 : 76);

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [article, bold, semibold, logo] = await Promise.all([
    getArticle(slug),
    asset("assets/fonts/Inter-Bold.ttf"),
    asset("assets/fonts/Inter-SemiBold.ttf"),
    asset("public/wesafe-inline-000.svg"),
  ]);
  const title = String(article?.title ?? "Le blog de la sécurité privée").trim();
  const category = String(article?.category ?? "Blog").trim();
  // Logo tracé uniquement en chemins (le logo complet contient une image intégrée que satori n'affiche pas)
  const logoSrc = `data:image/svg+xml;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 96px 64px",
        backgroundColor: "#fbfbfe",
        backgroundImage: `radial-gradient(circle at 100% 0%, ${PRIMARY}26 0%, transparent 55%), radial-gradient(circle at 85% 100%, ${PRIMARY}14 0%, transparent 45%)`,
        fontFamily: "Inter",
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: rendu par ImageResponse (satori), pas par le navigateur */}
      <img src={logoSrc} alt="" height={60} width={178} />

      <div style={{ display: "flex", flexDirection: "column", gap: 28, maxWidth: 1000 }}>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: `${PRIMARY}1a`,
            color: PRIMARY,
            fontSize: 26,
            fontWeight: 600,
          }}
        >
          {category}
        </div>
        <div
          style={{
            display: "flex",
            color: INK,
            fontSize: titleSize(title),
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: "-0.03em",
          }}
        >
          {title}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 14, color: MUTED, fontSize: 26, fontWeight: 600 }}>
        <div style={{ display: "flex", width: 10, height: 10, borderRadius: 999, backgroundColor: PRIMARY }} />
        wesafeapp.fr/blog
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Inter", data: bold, weight: 700, style: "normal" },
        { name: "Inter", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
