import type { Metadata, Viewport } from "next";

/** Paiement ouvert depuis l'app mobile : jamais indexé. */
export const metadata: Metadata = {
  title: "Paiement sécurisé · WeSafe",
  robots: { index: false, follow: false },
};

/** Pas de zoom automatique d'iOS au clic sur un champ (carte bancaire, e-mail…). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function AppPaymentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
