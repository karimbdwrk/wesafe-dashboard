"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

import { loadAdminAccess } from "@/lib/admin-access";
import { canOpenPath } from "@/lib/admin-permissions";

const CENTERS = "/dashboard/formation/centres";
const TRAINERS = "/dashboard/formation/formateurs";

/**
 * Ancienne file de validation : les décisions se prennent maintenant dans les
 * fiches des pages Centres de formation et Formateurs. Les anciens liens mènent
 * aux éléments en attente de la première page autorisée.
 */
export default function LegacyValidationPage() {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    loadAdminAccess().then((access) => {
      if (!alive) return;
      const target = canOpenPath(access, CENTERS) || !canOpenPath(access, TRAINERS) ? CENTERS : TRAINERS;
      router.replace(`${target}?filtre=en-attente`);
    });
    return () => {
      alive = false;
    };
  }, [router]);
  return null;
}
