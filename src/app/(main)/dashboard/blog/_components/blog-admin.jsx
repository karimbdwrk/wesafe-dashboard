"use client";

import { useEffect, useState } from "react";

import { ExternalLink, Eye, EyeOff, MoreHorizontal, Newspaper, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, Pill, SearchField, Segmented } from "@/app/(main)/dashboard/_components/space-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminAccess } from "@/lib/admin-access";
import { can } from "@/lib/admin-permissions";
import { refreshPublicBlog } from "@/lib/blog";
import { supabase } from "@/lib/supabase/supabaseClient";
import { cn } from "@/lib/utils";

import { ArticleEditor } from "./article-editor";

/** Blog (super admin) : articles publiés et brouillons, éditeur plein écran. */

const COLUMNS =
  "id, slug, title, excerpt, content, cover_image, author, category, reading_time, published, published_at, created_at";

const FILTERS = [
  { key: "all", label: "Tous" },
  { key: "published", label: "Publiés" },
  { key: "draft", label: "Brouillons" },
];

const frDate = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function ArticleCard({ article, onOpen, onTogglePublish, onDelete, rights }) {
  const [failed, setFailed] = useState(false);
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs transition-[box-shadow,transform] duration-200 hover:shadow-md has-[button[data-open]:active]:scale-[0.99]">
      <div className="aspect-[16/9] overflow-hidden bg-muted">
        {article.cover_image && !failed ? (
          // biome-ignore lint/performance/noImgElement: image Supabase Storage
          <img
            src={article.cover_image}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted to-muted-foreground/10">
            <Newspaper className="size-8 text-muted-foreground/50" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="flex items-center gap-1.5 text-muted-foreground text-xs">
          {article.category && <span className="font-semibold text-primary">{article.category}</span>}
          {article.category && <span aria-hidden="true">·</span>}
          <span>
            {article.published && article.published_at
              ? frDate(article.published_at)
              : `Créé le ${frDate(article.created_at)}`}
          </span>
        </p>
        <h3 className="line-clamp-2 font-semibold text-[1.0625rem] leading-snug tracking-[-0.01em]">
          {/* Bouton étiré : toute la carte ouvre l'éditeur */}
          <button
            type="button"
            data-open
            onClick={() =>
              rights.update
                ? onOpen(article)
                : article.published && window.open(`/blog/${article.slug}`, "_blank", "noopener,noreferrer")
            }
            className="text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
          >
            {article.title || "Sans titre"}
          </button>
        </h3>
        {article.excerpt && <p className="line-clamp-2 text-muted-foreground text-sm">{article.excerpt}</p>}

        <div className="mt-auto flex items-center gap-2 pt-3">
          <Pill
            className={
              article.published
                ? "bg-green-500/12 text-green-700 dark:text-green-400"
                : "bg-muted text-muted-foreground"
            }
          >
            {article.published ? "Publié" : "Brouillon"}
          </Pill>
          {article.reading_time && <span className="text-muted-foreground text-xs">{article.reading_time} min</span>}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              aria-label={`Actions pour ${article.title}`}
              className="relative z-10 ml-auto flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-muted"
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-xl">
              {rights.update && (
                <DropdownMenuItem onSelect={() => onOpen(article)}>
                  <Pencil /> Modifier
                </DropdownMenuItem>
              )}
              {article.published && (
                <DropdownMenuItem asChild>
                  <a href={`/blog/${article.slug}`} target="_blank" rel="noreferrer">
                    <ExternalLink /> Voir sur le site
                  </a>
                </DropdownMenuItem>
              )}
              {rights.validate && (
                <DropdownMenuItem onSelect={() => onTogglePublish(article)}>
                  {article.published ? <EyeOff /> : <Eye />}
                  {article.published ? "Repasser en brouillon" : "Publier"}
                </DropdownMenuItem>
              )}
              {rights.delete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(article)}>
                    <Trash2 /> Supprimer
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </li>
  );
}

export function BlogAdmin() {
  const [articles, setArticles] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState({ open: false, article: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const access = useAdminAccess();
  const rights = {
    update: can(access, "blog", "update"),
    validate: can(access, "blog", "validate"),
    delete: can(access, "blog", "delete"),
  };

  async function load() {
    const { data, error } = await supabase.from("articles").select(COLUMNS).order("created_at", { ascending: false });
    if (error) toast.error("Les articles n'ont pas pu être chargés.", { description: error.message });
    setArticles(data ?? []);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: chargement initial unique
  useEffect(() => {
    load();
  }, []);

  const patch = (id, changes) => setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, ...changes } : a)));

  async function setPublished(article, published, { silent } = {}) {
    const changes = {
      published,
      published_at: published ? (article.published_at ?? new Date().toISOString()) : null,
    };
    patch(article.id, changes);
    const { error } = await supabase.from("articles").update(changes).eq("id", article.id);
    if (error) {
      patch(article.id, { published: article.published, published_at: article.published_at });
      toast.error("Le statut n'a pas pu être changé.", { description: error.message });
      return;
    }
    refreshPublicBlog(article.slug);
    if (silent) return;
    toast.success(published ? "Article publié" : "Article repassé en brouillon", {
      description: article.title,
      action: { label: "Annuler", onClick: () => setPublished(article, article.published, { silent: true }) },
    });
  }

  async function confirmDelete() {
    const target = deleteTarget;
    setDeleteTarget(null);
    const { error } = await supabase.from("articles").delete().eq("id", target.id);
    if (error) {
      toast.error("L'article n'a pas été supprimé.", { description: error.message });
      return;
    }
    setArticles((prev) => prev.filter((a) => a.id !== target.id));
    refreshPublicBlog(target.slug);
    toast.success("Article supprimé", { description: target.title });
  }

  function onSaved(saved) {
    setArticles((prev) => {
      if (!saved) return prev;
      const exists = prev.some((a) => a.id === saved.id);
      return exists ? prev.map((a) => (a.id === saved.id ? { ...a, ...saved } : a)) : [saved, ...prev];
    });
  }

  const list = articles ?? [];
  const counts = {
    all: list.length,
    published: list.filter((a) => a.published).length,
    draft: list.filter((a) => !a.published).length,
  };
  const categories = [...new Set(list.map((a) => a.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const query = search.trim().toLowerCase();
  const visible = list.filter(
    (a) =>
      (filter === "all" || (filter === "published") === !!a.published) &&
      (!query || [a.title, a.excerpt, a.category, a.author].some((v) => v?.toLowerCase().includes(query))),
  );

  const openNew = () => setEditor({ open: true, article: null });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Blog"
        description="Articles publiés sur wesafeapp.fr/blog. Les brouillons ne sont visibles qu'ici."
        actions={
          <Button onClick={openNew} disabled={!rights.update} className="h-9 gap-1.5 rounded-full px-4">
            <Plus className="size-4" aria-hidden="true" />
            Nouvel article
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          label="Statut"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((f) => ({ ...f, count: articles ? counts[f.key] : null }))}
        />
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Titre, catégorie, auteur"
          className="sm:ml-auto sm:w-72"
        />
      </div>

      {!articles ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <li key={i} className="overflow-hidden rounded-2xl border border-border/60 bg-card">
              <div className="aspect-[16/9] animate-pulse bg-muted" />
              <div className="flex flex-col gap-2 p-4">
                <span className="h-3 w-1/3 animate-pulse rounded-full bg-muted" />
                <span className="h-4 w-4/5 animate-pulse rounded-full bg-muted" />
                <span className="h-3 w-full animate-pulse rounded-full bg-muted" />
              </div>
            </li>
          ))}
        </ul>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-border/60 border-dashed px-6 py-20 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-muted">
            <Newspaper className="size-6 text-muted-foreground" aria-hidden="true" />
          </span>
          <p className="font-medium">Aucun article pour l'instant</p>
          <p className="max-w-sm text-muted-foreground text-sm">
            Rédigez votre premier article : il reste en brouillon tant que vous ne le publiez pas.
          </p>
          <Button onClick={openNew} disabled={!rights.update} className="mt-2 h-9 gap-1.5 rounded-full px-4">
            <Plus className="size-4" aria-hidden="true" />
            Nouvel article
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground text-sm">
          {query ? "Aucun article ne correspond à cette recherche." : "Aucun article dans cette catégorie."}
        </p>
      ) : (
        <ul className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3")}>
          {visible.map((article) => (
            <ArticleCard
              rights={rights}
              key={article.id}
              article={article}
              onOpen={(a) => setEditor({ open: true, article: a })}
              onTogglePublish={(a) => setPublished(a, !a.published)}
              onDelete={setDeleteTarget}
            />
          ))}
        </ul>
      )}

      <ArticleEditor
        open={editor.open}
        article={editor.article}
        categories={categories}
        onOpenChange={(open) => setEditor((e) => ({ ...e, open }))}
        onSaved={onSaved}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet article ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {deleteTarget?.title} » sera supprimé définitivement
              {deleteTarget?.published ? " et retiré du site" : ""}. Pour seulement le masquer, repassez-le en
              brouillon.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-white hover:bg-destructive/90">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
