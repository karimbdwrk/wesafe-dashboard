/**
 * Structure d'un article du blog, lue dans son HTML (éditeur du back-office) :
 * aucune colonne en plus, des conventions de rédaction.
 *
 *  - H2 « En bref »                      → encadré résumé en tête (40 à 60 mots conseillés)
 *  - H2 « Questions fréquentes » / « FAQ » → H3 = question, blocs suivants = réponse ; FAQPage en JSON-LD
 *  - H2 « Sources »                      → bloc des sources en fin d'article
 *  - autres H2                           → sommaire automatique (ancres)
 *  - <table>                             → enveloppé pour défiler sur mobile
 *
 * Le HTML vient de l'éditeur (blocs à plat : h2, h3, p, ul, ol, blockquote,
 * table) : un découpage des balises de premier niveau suffit, sans dépendance.
 * Fonctions pures, utilisables côté serveur (page) et navigateur (éditeur).
 */

export const SUMMARY_WORDS = { min: 40, max: 60 };

const SECTION_KINDS = [
  { kind: "summary", test: /^en\s+bref\b/i },
  { kind: "faq", test: /^(faq|questions?\s+fr[ée]quentes?)\b/i },
  { kind: "sources", test: /^(sources?|r[ée]f[ée]rences)\b/i },
];

/** Titres des blocs insérés par l'éditeur (mêmes libellés que les conventions). */
export const SECTION_TITLES = { summary: "En bref", faq: "Questions fréquentes", sources: "Sources" };

const decodeEntities = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));

/** Texte brut d'un fragment HTML. */
export const htmlText = (html) =>
  decodeEntities(String(html ?? "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

const wordCount = (html) => htmlText(html).split(" ").filter(Boolean).length;

const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "section";

const VOID = new Set(["br", "hr", "img", "wbr"]);

/** Blocs de premier niveau : { tag, html, inner }. Le texte nu devient un paragraphe. */
export function topLevelBlocks(html) {
  const source = String(html ?? "");
  const blocks = [];
  const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi;
  let depth = 0;
  let start = 0;
  let tag = null;
  let cursor = 0;
  for (const m of source.matchAll(re)) {
    const [full, closing, rawName, selfClosing] = m;
    const name = rawName.toLowerCase();
    if (depth === 0 && !closing) {
      const loose = source.slice(cursor, m.index);
      if (loose.trim()) blocks.push({ tag: "p", html: `<p>${loose.trim()}</p>`, inner: loose.trim() });
      if (VOID.has(name) || selfClosing) {
        cursor = m.index + full.length;
        continue;
      }
      tag = name;
      start = m.index;
      depth = 1;
      continue;
    }
    if (depth === 0 || VOID.has(name) || selfClosing) continue;
    depth += closing ? -1 : 1;
    if (depth === 0) {
      const end = m.index + full.length;
      const outer = source.slice(start, end);
      const openEnd = outer.indexOf(">") + 1;
      blocks.push({ tag, html: outer, inner: outer.slice(openEnd, outer.length - `</${tag}>`.length) });
      cursor = end;
    }
  }
  const rest = source.slice(cursor);
  if (depth > 0) blocks.push({ tag: tag ?? "p", html: source.slice(start), inner: "" });
  else if (rest.trim()) blocks.push({ tag: "p", html: `<p>${rest.trim()}</p>`, inner: rest.trim() });
  return blocks;
}

/** Nature d'une section d'après son titre H2 : summary, faq, sources ou body. */
export const sectionKind = (title) =>
  SECTION_KINDS.find((k) => k.test.test(String(title ?? "").trim()))?.kind ?? "body";

/** Tableau enveloppé (défilement horizontal sur mobile). */
const withTables = (blocks) =>
  blocks.map((b) => (b.tag === "table" ? `<div data-table="">${b.html}</div>` : b.html)).join("");

/** Questions / réponses d'une section FAQ : H3 = question, blocs suivants = réponse. */
function faqItems(blocks) {
  const items = [];
  for (const b of blocks) {
    if (b.tag === "h3") items.push({ q: htmlText(b.inner), parts: [] });
    else if (items.length) items.at(-1).parts.push(b.html);
  }
  return items.filter((i) => i.q && i.parts.length).map((i) => ({ q: i.q, a: htmlText(i.parts.join(" ")) }));
}

/**
 * Article → { summary, toc, bodyHtml, faq, sourcesHtml }.
 * `bodyHtml` garde l'ordre de rédaction (FAQ comprise, avec ancres) ; le résumé
 * et les sources en sont retirés pour être affichés en tête et en fin.
 */
export function structureArticle(html) {
  const sections = [{ title: null, kind: "intro", blocks: [] }];
  for (const block of topLevelBlocks(html)) {
    if (block.tag === "h2") {
      const title = htmlText(block.inner);
      sections.push({ title, titleHtml: block.inner, kind: sectionKind(title), blocks: [] });
    } else sections.at(-1).blocks.push(block);
  }

  const used = new Set();
  const anchor = (title) => {
    const base = slugify(title);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };

  let summary = null;
  let sourcesHtml = null;
  let faq = [];
  const toc = [];
  const body = [];

  for (const s of sections) {
    if (s.kind === "intro") {
      body.push(withTables(s.blocks));
    } else if (s.kind === "summary" && !summary) {
      summary = { html: withTables(s.blocks), words: wordCount(s.blocks.map((b) => b.html).join(" ")) };
    } else if (s.kind === "sources" && !sourcesHtml) {
      sourcesHtml = withTables(s.blocks);
    } else {
      const id = anchor(s.title);
      toc.push({ id, title: s.title });
      if (s.kind === "faq") faq = faqItems(s.blocks);
      body.push(`<h2 id="${id}">${s.titleHtml}</h2>${withTables(s.blocks)}`);
    }
  }

  return { summary, toc, bodyHtml: body.join(""), faq, sourcesHtml };
}

/** Bilan pour l'éditeur : longueur du « En bref », nombre de questions, présence des sources. */
export function articleStructureHints(html) {
  const { summary, toc, faq, sourcesHtml } = structureArticle(html);
  return { summaryWords: summary?.words ?? null, sections: toc.length, faq: faq.length, sources: Boolean(sourcesHtml) };
}
