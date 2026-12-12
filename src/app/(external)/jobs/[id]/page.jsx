"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useParams } from "next/navigation";

import { ChevronLeft, Search } from "lucide-react";

import { JobDetail } from "@/components/jobs/job-detail";
import { supabase } from "@/lib/supabase/supabaseClient";

export default function JobPage() {
  const { id } = useParams();
  const [job, setJob] = useState(undefined);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("jobs")
      .select("*, companies(name, logo_url, subscription_status)")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => setJob(data ?? null));
  }, [id]);

  return (
    <div className="mt-16 min-h-dvh bg-background">
      <div className="mx-auto max-w-3xl px-6 pt-6 md:pt-10 lg:px-10">
        <Link
          href="/jobs"
          className="-ml-1.5 inline-flex h-9 items-center gap-0.5 rounded-full pr-3 pl-1.5 font-medium text-[0.9375rem] text-primary transition-colors hover:bg-primary/10 active:opacity-60"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
          Offres
        </Link>

        <div className="mt-6">
          {job === undefined ? (
            <DetailSkeleton />
          ) : job === null ? (
            <div className="flex flex-col items-center py-24 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <Search className="size-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-semibold text-[1.25rem] text-foreground">Offre introuvable</h1>
              <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                Elle a peut-être été pourvue ou retirée par l'entreprise.
              </p>
              <Link
                href="/jobs"
                className="mt-6 inline-flex h-10 items-center rounded-full bg-muted px-5 font-semibold text-[0.875rem] text-foreground active:opacity-70"
              >
                Voir toutes les offres
              </Link>
            </div>
          ) : (
            <JobDetail job={job} />
          )}
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="flex items-center gap-4">
        <div className="size-16 rounded-[18px] bg-muted" />
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded-full bg-muted" />
          <div className="h-3 w-24 rounded-full bg-muted" />
        </div>
      </div>
      <div className="mt-6 h-8 w-3/4 rounded-full bg-muted" />
      <div className="mt-6 h-20 rounded-[20px] bg-muted" />
      <div className="mt-8 space-y-2">
        <div className="h-3 rounded-full bg-muted" />
        <div className="h-3 w-11/12 rounded-full bg-muted" />
        <div className="h-3 w-4/5 rounded-full bg-muted" />
      </div>
    </div>
  );
}
