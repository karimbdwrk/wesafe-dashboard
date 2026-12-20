import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

const TITLE = "Contacter WeSafe : support recrutement sécurité privée";
const DESCRIPTION =
  "Une question sur WeSafe ? Notre équipe vous répond dans les meilleurs délais, généralement sous 24h.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  absolute: true,
  description: DESCRIPTION,
  path: "/contact",
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
