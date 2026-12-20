import { jsonLdDocument, serializeJsonLd } from "@/lib/seo/jsonld";

type Node = Record<string, unknown>;

/** Balise JSON-LD : un nœud seul ou plusieurs (regroupés dans un @graph). */
export function JsonLd({ data }: { data: Node | Node[] }) {
  const doc = Array.isArray(data) ? jsonLdDocument(...data) : data["@context"] ? data : jsonLdDocument(data);
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD sérialisé par serializeJsonLd (« < » échappé)
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(doc) }}
    />
  );
}
