"use client";

import { useEffect } from "react";

import { useParams, useRouter } from "next/navigation";

import { PageSkeleton } from "@/app/(main)/dashboard/_components/space-ui";

/** Ancienne page de modification : le formulaire s'ouvre désormais en modale sur la fiche. */
export default function EditTrainingPage() {
  const { id } = useParams();
  const router = useRouter();
  useEffect(() => router.replace(`/dashboard/centre/formations/${id}?modifier=1`), [id, router]);
  return <PageSkeleton />;
}
