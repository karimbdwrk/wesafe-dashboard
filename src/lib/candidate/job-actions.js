"use client";

/**
 * Offres d'emploi côté candidat connecté sur le site : offres déjà postulées,
 * favoris (table wishlists) et candidature. Mêmes règles que l'app
 * (wesafe-app/app/job.jsx et DataContext.applyToJob) :
 *   • un débutant (profiles.is_beginner) ne peut pas postuler (bloqué aussi
 *     par trigger sur applications) ;
 *   • le profil doit être vérifié (profile_status = verified) ;
 *   • candidature = applications (applied) + application_status_events +
 *     notification à l'entreprise + email (Edge Function send-application-email).
 *
 * État partagé entre la liste des offres et le détail (une seule lecture),
 * via useSyncExternalStore.
 */
import { useEffect, useSyncExternalStore } from "react";

import { supabase } from "@/lib/supabase/supabaseClient";

const initial = { status: "loading", profile: null, applied: new Set(), wished: new Set() };
let state = initial;
let loading = null;
const listeners = new Set();

const emit = (patch) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};

async function load() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return emit({ status: "anon" });
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, firstname, lastname, email, is_beginner, profile_status")
    .eq("id", user.id)
    .maybeSingle();
  // Entreprise, centre ou admin : ni favoris ni candidature
  if (!profile) return emit({ status: "other" });
  const [{ data: apps }, { data: wishes }] = await Promise.all([
    supabase.from("applications").select("job_id").eq("candidate_id", user.id),
    supabase.from("wishlists").select("job_id").eq("profile_id", user.id),
  ]);
  emit({
    status: "candidate",
    profile,
    applied: new Set((apps ?? []).map((a) => a.job_id)),
    wished: new Set((wishes ?? []).map((w) => w.job_id)),
  });
}

function ensureLoaded() {
  if (!loading) loading = load().catch(() => emit({ status: "anon" }));
  return loading;
}

// Connexion / déconnexion : on recharge
if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
      loading = null;
      state = initial;
      ensureLoaded();
    }
  });
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** { status: loading | anon | candidate | other, profile, applied, wished } */
export function useCandidateJobs() {
  useEffect(() => {
    ensureLoaded();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => initial,
  );
}

/** Ajoute ou retire une offre des favoris (optimiste). @returns {Promise<boolean>} nouvel état */
export async function toggleWish(jobId) {
  await ensureLoaded();
  const userId = state.profile?.id;
  if (!userId) return false;
  const was = state.wished.has(jobId);
  const next = new Set(state.wished);
  if (was) next.delete(jobId);
  else next.add(jobId);
  emit({ wished: next });
  const { error } = was
    ? await supabase.from("wishlists").delete().eq("profile_id", userId).eq("job_id", jobId)
    : await supabase.from("wishlists").insert({ profile_id: userId, job_id: jobId });
  if (error) {
    const back = new Set(state.wished);
    if (was) back.add(jobId);
    else back.delete(jobId);
    emit({ wished: back });
    throw error;
  }
  return !was;
}

/**
 * Pourquoi le candidat ne peut pas postuler (null s'il le peut).
 * @returns {null | "beginner" | "unverified" | "applied"}
 */
export function applyBlocker(job) {
  if (state.applied.has(job.id)) return "applied";
  if (state.profile?.is_beginner) return "beginner";
  if (state.profile?.profile_status !== "verified") return "unverified";
  return null;
}

/** Postule à une offre (mêmes étapes que l'app). */
export async function applyToJob(job) {
  const p = state.profile;
  if (!p) throw new Error("Connectez-vous pour postuler.");
  const companyId = job.company_id;

  const { data: application, error } = await supabase
    .from("applications")
    .insert({
      candidate_id: p.id,
      job_id: job.id,
      company_id: companyId,
      current_status: "applied",
      company_notification: true,
      updated_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;

  emit({ applied: new Set(state.applied).add(job.id) });

  // Suite non bloquante : la candidature est enregistrée
  const applicantName = [p.firstname, p.lastname].filter(Boolean).join(" ");
  await Promise.allSettled([
    supabase
      .from("application_status_events")
      .insert({ application_id: application.id, status: "applied", updated_by: "candidate" }),
    supabase.from("notifications").insert({
      recipient_id: companyId,
      actor_id: p.id,
      type: "application_submitted",
      title: "Candidature soumise",
      body: "Un candidat vient de postuler à votre offre d'emploi.",
      entity_type: "application",
      entity_id: application.id,
    }),
    (async () => {
      const { data: company } = await supabase
        .from("companies")
        .select("name, email")
        .eq("id", companyId)
        .maybeSingle();
      if (!company?.email || !p.email) return;
      await supabase.functions.invoke("send-application-email", {
        body: {
          applicantName: applicantName || "Candidat",
          applicantEmail: p.email,
          offerTitle: job.title,
          companyEmail: company.email,
          companyName: company.name ?? "Entreprise",
        },
      });
    })(),
  ]);
  return application;
}
