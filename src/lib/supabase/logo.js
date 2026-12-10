import { supabase } from "@/lib/supabase/supabaseClient";

/** Bucket public des logos (entreprises et centres), comme dans l'app. */
export const LOGO_BUCKET = "logos";

/** Événement émis après un changement de logo : la barre latérale se met à jour. */
export const LOGO_EVENT = "wesafe:logo";

/**
 * Envoie un logo (image déjà recadrée) dans `logos/<id>/` puis enregistre son
 * URL publique dans `<table>.logo_url` (companies ou training_centers) —
 * miroir de wesafe-app/components/LogoUploader.jsx. Nom de fichier unique :
 * pas d'écrasement ni de cache périmé.
 */
export async function uploadLogo({ table, id, blob }) {
  const path = `${id}/logo-${Date.now()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(LOGO_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
  if (uploadError) throw uploadError;
  const {
    data: { publicUrl },
  } = supabase.storage.from(LOGO_BUCKET).getPublicUrl(path);
  const { error } = await supabase.from(table).update({ logo_url: publicUrl }).eq("id", id);
  if (error) throw error;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(LOGO_EVENT, { detail: publicUrl }));
  return publicUrl;
}
