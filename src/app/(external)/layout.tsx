import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JsonLd } from "@/components/seo/json-ld";
import { organization, website } from "@/lib/seo/jsonld";

export default function ExternalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Organisation complète sur chaque page publique : les schémas des pages y renvoient par @id */}
      <JsonLd data={[organization(), website()]} />
      <Header />
      <main>{children}</main>
      <Footer />
    </>
  );
}
