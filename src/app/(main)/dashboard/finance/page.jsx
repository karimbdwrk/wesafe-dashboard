"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/supabaseClient";

import { ChartAreaInteractive } from "./_components/chart-area-interactive";
import { loadFinanceTransactions } from "./_components/revenue";
import { SectionCards } from "./_components/section-cards";
import { TransactionsTable } from "./_components/transactions-table";

export default function Page() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(true);
  const [transactions, setTransactions] = useState([]);

  useEffect(() => {
    async function checkAuth() {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) {
        router.replace("/dashboard/default");
        return;
      }
      const { data: admin } = await supabase.from("admins").select("role").eq("id", user.id).maybeSingle();
      if (admin?.role !== "super_admin") {
        router.replace("/dashboard/default");
        return;
      }
      setIsAuthorized(true);
    }
    checkAuth();
  }, [router]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: isAuthorized is the intentional trigger
  useEffect(() => {
    if (!isAuthorized) return;
    loadFinanceTransactions().then(setTransactions);
  }, [isAuthorized]);

  if (!isAuthorized) return null;

  return (
    <div className="flex flex-col gap-4 **:data-[slot=card]:shadow-xs">
      <SectionCards transactions={transactions} />
      <div className="@container/main flex flex-col gap-4 md:gap-6">
        <ChartAreaInteractive transactions={transactions} />
        {/* <PrimaryAccount />
              <NetWorth />
              <MonthlyCashFlow />
              <SavingsRate /> */}
      </div>

      {/* <div className='grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]'> */}
      <div className="@container/main flex flex-col gap-4 md:gap-6">
        <TransactionsTable transactions={transactions} />
        {/* <div className="flex flex-col gap-4">
                <CashFlowOverview />

                <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-2">
                  <SpendingBreakdown />
                  <IncomeReliability />
                </div>
              </div> */}

        {/* <CardOverview /> */}
      </div>
    </div>
  );
}
