/**
 * Espace formateur du candidat sur le site (/dashboard/candidat/formateur).
 * Mêmes règles que l'app (app/trainerspace.jsx) : spécialités groupées
 * (table trainer_specialty_groups), pièce d'identité du profil candidat,
 * justificatifs communs (category_code NULL) valables pour toutes les
 * spécialités. Les justificatifs se photographient dans l'app.
 */
import { supabase } from "@/lib/supabase/supabaseClient";

/** Justificatifs communs à toutes les spécialités (TRAINER_DOC_TYPES.shared dans l'app). */
export const SHARED_TRAINER_DOC_TYPES = ["cnaps_trainer_card", "trainer_certificate"];

/** Espace formateur : null si le candidat n'est pas formateur (invitations quand même chargées). */
export async function fetchMyTrainerSpace(candidateId, email) {
  const invitationsQuery = supabase
    .from("trainer_invitations")
    .select("id, message, created_at, expires_at, training_centers(name, city)")
    .eq("email", (email ?? "").toLowerCase())
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  const [{ data: trainer, error }, { data: invitations }, { data: profile }, { data: categories }, { data: groups }] =
    await Promise.all([
      supabase
        .from("trainers")
        .select(
          "id, status, trainer_documents(id, category_code, doc_type, file_path, number, issued_at, expires_at, status, rejection_reason, created_at), trainer_category_status(category_code, status, expires_at, rejection_reason, verified_at), center_trainers(center_id, status, source, started_at, training_centers(id, name, city, logo_url))",
        )
        .eq("id", candidateId)
        .maybeSingle(),
      invitationsQuery,
      supabase.from("profiles").select("id_verification_status, id_type").eq("id", candidateId).single(),
      supabase.from("training_categories").select("code, family, label"),
      supabase.from("trainer_specialty_groups").select("category_code, leader_code, label"),
    ]);
  if (error) throw error;

  const { data: applications } = trainer
    ? await supabase
        .from("trainer_job_applications")
        .select("id, status, created_at, trainer_job_offers(id, title, city, training_centers(name))")
        .eq("candidate_id", candidateId)
        .order("created_at", { ascending: false })
    : { data: [] };

  return {
    trainer,
    invitations: invitations ?? [],
    profile,
    categories: categories ?? [],
    groups: groups ?? [],
    applications: applications ?? [],
  };
}

/**
 * Une ligne par spécialité : catégories regroupées sous leur catégorie de tête
 * (SST + MAC SST…), avec le libellé du groupe.
 */
export function trainerSpecialties(statusRows = [], categories = [], groups = []) {
  const byCode = Object.fromEntries(categories.map((c) => [c.code, c]));
  const groupOf = Object.fromEntries(groups.map((g) => [g.category_code, g]));
  const seen = new Map();
  for (const row of statusRows) {
    const group = groupOf[row.category_code];
    const leader = group?.leader_code ?? row.category_code;
    if (seen.has(leader)) continue;
    const leaderRow = statusRows.find((r) => r.category_code === leader) ?? row;
    seen.set(leader, {
      code: leader,
      category: byCode[leader] ?? { code: leader, label: leader },
      label: group?.label ?? byCode[leader]?.label ?? leader,
      status: leaderRow.status,
      expires_at: leaderRow.expires_at,
      rejection_reason: leaderRow.rejection_reason,
    });
  }
  return [...seen.values()];
}

export async function becomeTrainer(candidateId) {
  const { error } = await supabase.from("trainers").insert({ id: candidateId });
  if (error) throw error;
}

export async function respondTrainerInvitation(invitationId, accept) {
  const { error } = await supabase.rpc("respond_trainer_invitation", {
    p_invitation_id: invitationId,
    p_accept: accept,
  });
  if (error) throw error;
}

export async function leaveTrainingCenter(candidateId, centerId) {
  const { error } = await supabase
    .from("center_trainers")
    .update({ status: "ended" })
    .eq("center_id", centerId)
    .eq("trainer_id", candidateId);
  if (error) throw error;
}
