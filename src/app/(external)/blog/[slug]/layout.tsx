import type { Metadata } from "next";

import { JsonLd } from "@/components/seo/json-ld";
import { getArticle } from "@/lib/blog-server";
import { OG_IMAGE } from "@/lib/seo";
import { blogArticle } from "@/lib/seo/jsonld";

type Props = {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticle(slug);

  if (!article) {
    return { title: "Article introuvable" };
  }

  const title = article.title;
  const description = article.excerpt ?? `Article du blog WeSafe : ${article.title}.`;

  return {
    title,
    description,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: {
      title,
      description,
      url: `/blog/${slug}`,
      siteName: "WeSafe",
      locale: "fr_FR",
      type: "article",
      publishedTime: article.published_at ?? undefined,
      modifiedTime: article.updated_at ?? article.published_at ?? undefined,
      authors: article.author ? [article.author] : undefined,
      images: article.cover_image ? [{ url: article.cover_image }] : [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: article.cover_image ? [article.cover_image] : [OG_IMAGE.url],
    },
  };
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
