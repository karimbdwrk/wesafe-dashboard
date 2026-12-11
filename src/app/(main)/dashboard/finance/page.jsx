"use client";

import { FinanceAdmin } from "./_components/finance-admin";

// Accès réservé au super admin : SuperAdminGuard (layout.tsx) ; la RLS fait foi.
export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col pb-10">
      <FinanceAdmin />
    </div>
  );
}
