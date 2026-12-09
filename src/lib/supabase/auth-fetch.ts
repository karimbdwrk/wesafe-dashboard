import { supabase } from "@/lib/supabase/supabaseClient";

/**
 * POST JSON vers une route API du site en joignant le JWT de la session
 * (vérifié côté serveur par `getRequestUser`).
 */
export async function postWithAuth(url: string, body: unknown): Promise<Response> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}
