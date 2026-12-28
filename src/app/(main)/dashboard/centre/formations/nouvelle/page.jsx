"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

import { PageSkeleton } from "@/app/(main)/dashboard/_components/space-ui";

/** Ancienne page de création : le formulaire s'ouvre désormais en modale sur « Mes formations ». */
export default function NewTrainingPage() {
  const router = useRouter();
  useEffect(() => router.replace("/dashboard/centre/formations?nouvelle=1"), [router]);
  return <PageSkeleton />;
}
