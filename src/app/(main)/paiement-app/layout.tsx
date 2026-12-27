import type { Metadata } from "next";

/** Paiement ouvert depuis l'app mobile : jamais indexé. */
export const metadata: Metadata = {
  title: "Paiement sécurisé · WeSafe",
  robots: { index: false, follow: false },
};

export default function AppPaymentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
