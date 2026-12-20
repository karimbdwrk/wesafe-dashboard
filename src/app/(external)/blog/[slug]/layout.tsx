import type { Metadata } from "next";

import { JsonLd } from "@/components/seo/json-ld";
import { getArticle } from "@/lib/blog-server";
import { pageMetadata } from "@/lib/seo";
import { blogArticle } from "@/lib/seo/jsonld";

type Props = {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: "Article introuvable" };

  return pageMetadata({
    title: article.title,
    description: article.excerpt ?? `Article du blog WeSafe : ${article.title}.`,
    path: `/blog/${slug}`,
    // Image de partage : opengraph-image.tsx / twitter-image.tsx (titre + catégorie), prioritaires
    type: "article",
    openGraph: {
      publishedTime: article.published_at ?? undefined,
      modifiedTime: article.updated_at ?? article.published_at ?? undefined,
      authors: article.author ? [article.author] : undefined,
      section: article.category ?? undefined,
    },
  });
}

export default async function BlogArticleLayout({ children, params }: Props) {
  const { slug } = await params;
  const article = await getArticle(slug);

  if (!article) return children;

  return (
    <>
      <JsonLd data={blogArticle(article)} />
      {children}
    </>
  );
}
