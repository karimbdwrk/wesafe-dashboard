import Link from "next/link";

import { Newspaper } from "lucide-react";

/** Article inexistant ou dépublié : réponse 404 avec un retour vers le blog. */
export default function ArticleNotFound() {
  return (
    <div className="mt-16 flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        <Newspaper className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <h1 className="mt-4 font-semibold text-[1.25rem] text-foreground">Article introuvable</h1>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">Il a peut-être été retiré ou son adresse a changé.</p>
      <Link
        href="/blog"
        className="mt-6 inline-flex h-10 items-center rounded-full bg-muted px-5 font-semibold text-[0.875rem] text-foreground active:opacity-70"
      >
        Tous les articles
      </Link>
    </div>
  );
}
