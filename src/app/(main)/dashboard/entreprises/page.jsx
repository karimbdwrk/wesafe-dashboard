"use client";

import { AccountsPage } from "../users/_components/accounts-page";

/** Back-office : comptes entreprises (validation du compte, du K-BIS, de la signature et du tampon). */
export default function CompaniesAdminPage() {
  return <AccountsPage kind="companies" />;
}
