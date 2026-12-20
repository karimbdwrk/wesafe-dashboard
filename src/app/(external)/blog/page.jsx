import { getPublishedArticles } from "@/lib/blog-server";

import { BlogIndex } from "./_components/blog-index";

// Rendu serveur, régénéré au plus toutes les heures
export const revalidate = 3600;

export default async function BlogPage() {
  const articles = await getPublishedArticles();
  return <BlogIndex articles={articles} />;
}
