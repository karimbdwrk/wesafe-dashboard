#!/usr/bin/env node

/**
 * Audit SEO du HTML brut des pages publiques (ce que voient Google et les IA,
 * sans JavaScript). Pour chaque route : statut, title, meta description,
 * canonical, robots, H1 (nombre et texte), <main> (nombre, mots), types JSON-LD.
 *
 *   npm run seo:audit                               # http://localhost:3310 (next start)
 *   npm run seo:audit -- --base https://wesafeapp.fr
 *   npm run seo:audit -- --json audit.json /jobs/<id> /blog/<slug>
 *
 * Routes : pages fixes + toutes les URL du sitemap (réécrites sur --base) +
 * routes passées en argument. Sortie : un bloc par route, ✗ = erreur, ! = à revoir.
 * Code de sortie 1 s'il reste des erreurs. Aucune dépendance (Node 18+).
 */
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  const [value] = args.splice(i, 2).slice(1);
  return value;
};
const BASE = option("--base", "http://localhost:3310").replace(/\/$/, "");
const JSON_OUT = option("--json", null);
const extra = args.filter((a) => a.startsWith("/"));

// Pages fixes (y compris celles qui ne sont pas dans le sitemap) ; la dernière doit répondre 404.
const STATIC = [
  "/",
  "/jobs",
  "/formations",
  "/tarifs",
  "/blog",
  "/contact",
  "/a-propos",
  "/mentions-legales",
  "/conditions-generales-d-utilisation",
  "/conditions-generales-de-vente",
  "/politique-de-confidentialite",
];
const NOT_FOUND = "/cette-page-n-existe-pas-seo-audit";

const TITLE_MAX = 60;
const DESC_MIN = 70;
const DESC_MAX = 160;
const THIN_WORDS = 300;

/* ─── HTML ─── */

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

const text = (html) =>
  decode(
    html
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

/** Attribut d'une balise <meta>/<link> trouvée par un autre attribut (ordre des attributs libre). */
function tagAttr(html, tag, key, value, wanted) {
  const re = new RegExp(`<${tag}\\b[^>]*>`, "gi");
  for (const [t] of html.matchAll(re)) {
    const k = new RegExp(`\\b${key}=["']${value}["']`, "i");
    if (!k.test(t)) continue;
    const m = new RegExp(`\\b${wanted}=["']([^"']*)["']`, "i").exec(t);
    if (m) return decode(m[1]);
  }
  return null;
}

/** <main> de premier niveau : du premier <main> au </main> correspondant. */
function mainContent(html) {
  const start = html.search(/<main\b/i);
  if (start === -1) return null;
  const re = /<(\/?)main\b[^>]*>/gi;
  re.lastIndex = start;
  let depth = 0;
  for (const m of html.matchAll(re)) {
    if (m.index < start) continue;
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index);
  }
  return html.slice(start);
}

function jsonLd(html) {
  const nodes = [];
  const errors = [];
  for (const [, raw] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(raw);
      for (const block of Array.isArray(data) ? data : [data]) {
        nodes.push(...(Array.isArray(block["@graph"]) ? block["@graph"] : [block]));
      }
    } catch (e) {
      errors.push(e.message);
    }
  }
  return { nodes, errors };
}

/* ─── Audit d'une page ─── */

async function fetchPage(path) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: { "user-agent": "wesafe-seo-audit" } });
  return { status: res.status, location: res.headers.get("location"), html: await res.text() };
}

function audit(path, { status, location, html }) {
  const errors = [];
  const warnings = [];
  const r = { path, status };

  if (status >= 300 && status < 400) {
    r.redirect = location;
    return { ...r, errors, warnings };
  }

  const head = html.slice(0, html.search(/<\/head>/i) + 1 || undefined);
  r.title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "").trim() || null;
  r.description = tagAttr(head, "meta", "name", "description", "content");
  r.canonical = tagAttr(head, "link", "rel", "canonical", "href");
  r.robots = tagAttr(head, "meta", "name", "robots", "content");
  r.ogImage = tagAttr(head, "meta", "property", "og:image", "content");
  r.h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(([, h]) => text(h));
  r.mains = (html.match(/<main\b/gi) ?? []).length;
  const main = mainContent(html);
  r.words = main
    ? text(main)
        .split(" ")
        .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
    : 0;
  const ld = jsonLd(html);
  r.jsonLd = ld.nodes.map((n) => [n["@type"]].flat().join("/"));
  const noindex = /noindex/i.test(r.robots ?? "");
  r.indexable = status === 200 && !noindex;

  if (path === NOT_FOUND) {
    if (status !== 404) errors.push(`page inexistante en ${status} au lieu de 404 (soft 404)`);
    return { ...r, errors, warnings };
  }
  if (status !== 200) errors.push(`statut ${status}`);

  if (!r.title) errors.push("title absent");
  else if (r.title.length > TITLE_MAX) warnings.push(`title long (${r.title.length} > ${TITLE_MAX})`);

  if (!r.description) errors.push("meta description absente");
  else if (r.description.length < DESC_MIN || r.description.length > DESC_MAX)
    warnings.push(`meta description de ${r.description.length} car. (${DESC_MIN}-${DESC_MAX})`);

  if (!r.canonical) (r.indexable ? errors : warnings).push("canonical absent");
  else {
    const canonicalPath = new URL(r.canonical, "https://wesafeapp.fr").pathname.replace(/\/$/, "") || "/";
    if (!r.canonical.startsWith("https://wesafeapp.fr")) errors.push(`canonical hors domaine : ${r.canonical}`);
    else if (canonicalPath !== (path.split("?")[0].replace(/\/$/, "") || "/"))
      warnings.push(`canonical vers ${canonicalPath}`);
  }

  if (r.h1.length !== 1) errors.push(`${r.h1.length} H1 au lieu de 1`);
  if (r.mains !== 1) (r.mains === 0 ? errors : warnings).push(`${r.mains} <main>`);
  if (r.indexable && r.words < THIN_WORDS) warnings.push(`contenu mince : ${r.words} mots dans <main>`);
  if (!r.ogImage) warnings.push("og:image absente");

  for (const e of ld.errors) errors.push(`JSON-LD invalide : ${e}`);
  const ids = ld.nodes.map((n) => n["@id"]).filter(Boolean);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) errors.push(`@id en double : ${[...new Set(dup)].join(", ")}`);
  if (!ld.nodes.some((n) => n["@id"] === "https://wesafeapp.fr/#organization"))
    warnings.push("Organization #organization absente");
  if (!noindex) {
    if (/^\/jobs\/[^/]+$/.test(path) && !r.jsonLd.includes("JobPosting")) warnings.push("JobPosting absent");
    if (/^\/blog\/[^/]+$/.test(path) && !r.jsonLd.includes("Article")) warnings.push("Article absent");
  } else if (r.jsonLd.includes("JobPosting")) errors.push("JobPosting sur une page noindex");
  const detail = /^\/(jobs|blog|formations|entreprises|centres)\/[^/]+$/.test(path);
  if (detail && status === 200 && !r.jsonLd.includes("BreadcrumbList")) warnings.push("BreadcrumbList absent");

  return { ...r, errors, warnings };
}

/* ─── Exécution ─── */

async function sitemapPaths() {
  try {
    const xml = (await fetchPage("/sitemap.xml")).html;
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => {
      const u = new URL(decode(loc.trim()));
      return u.pathname + u.search;
    });
  } catch {
    return [];
  }
}

const inSitemap = new Set(await sitemapPaths());
const paths = [...new Set([...STATIC, ...inSitemap, ...extra, NOT_FOUND])];

const results = [];
for (const path of paths) {
  try {
    const r = audit(path, await fetchPage(path));
    r.inSitemap = inSitemap.has(path);
    if (r.inSitemap && !r.indexable) r.errors.push("dans le sitemap mais non indexable");
    results.push(r);
  } catch (e) {
    results.push({ path, errors: [`requête impossible : ${e.message}`], warnings: [] });
  }
}

// Titles et descriptions en double entre pages indexables
for (const key of ["title", "description"]) {
  const seen = new Map();
  for (const r of results.filter((x) => x.indexable && x[key])) seen.set(r[key], [...(seen.get(r[key]) ?? []), r.path]);
  for (const [, list] of seen)
    if (list.length > 1)
      for (const r of results.filter((x) => list.includes(x.path)))
        r.warnings.push(`${key} identique à ${list.filter((p) => p !== r.path).join(", ")}`);
}

const short = (s, n = 90) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : (s ?? "—"));
for (const r of results) {
  const flag = r.errors.length ? "✗" : r.warnings.length ? "!" : "✓";
  console.log(
    `\n${flag} ${r.path}  [${r.status ?? "—"}]${r.inSitemap ? " · sitemap" : ""}${r.robots ? ` · ${r.robots}` : ""}`,
  );
  if (r.redirect) {
    console.log(`  redirige vers ${r.redirect}`);
  } else if (r.title !== undefined) {
    console.log(`  title        ${short(r.title)} (${r.title?.length ?? 0})`);
    console.log(`  description  ${short(r.description)} (${r.description?.length ?? 0})`);
    console.log(`  canonical    ${r.canonical ?? "—"}`);
    console.log(`  H1 (${r.h1.length})       ${r.h1.map((h) => short(h, 70)).join(" | ") || "—"}`);
    console.log(`  <main>       ${r.mains} · ${r.words} mots`);
    console.log(`  JSON-LD      ${r.jsonLd.join(", ") || "—"}`);
  }
  for (const e of r.errors) console.log(`  ✗ ${e}`);
  for (const w of r.warnings) console.log(`  ! ${w}`);
}

const errorCount = results.reduce((n, r) => n + r.errors.length, 0);
const warningCount = results.reduce((n, r) => n + r.warnings.length, 0);
console.log(`\n${results.length} routes · ${errorCount} erreur(s) · ${warningCount} point(s) à revoir · ${BASE}`);
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(results, null, 2));
process.exit(errorCount ? 1 : 0);
