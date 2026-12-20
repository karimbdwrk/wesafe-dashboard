import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

const TITLE = "Blog sécurité privée : métiers, CNAPS, SSIAP, salaires | WeSafe";
const DESCRIPTION = "Actualités et conseils sur la sécurité privée, les métiers du secteur et les nouveautés WeSafe.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  absolute: true,
  description: DESCRIPTION,
  path: "/blog",
});

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
