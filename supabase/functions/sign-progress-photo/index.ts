// Edge function para que el alumno obtenga URLs firmadas de sus fotos privadas
// usando solo su token de acceso.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { token, path } = await req.json();
    if (typeof token !== "string" || typeof path !== "string") {
      return json({ error: "invalid_input" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Validar token
    const { data: tokenRow } = await supabase
      .from("client_access_tokens")
      .select("user_id, client_id, revoked_at")
      .eq("token", token)
      .maybeSingle();

    if (!tokenRow || tokenRow.revoked_at) {
      return json({ error: "invalid_token" }, 401);
    }

    // Verificar que el path pertenece a este token (prefix check)
    const expectedPrefix = `${tokenRow.user_id}/${tokenRow.client_id}/`;
    if (!path.startsWith(expectedPrefix)) {
      return json({ error: "forbidden" }, 403);
    }

    const { data, error } = await supabase.storage
      .from("progress-photos")
      .createSignedUrl(path, 3600);

    if (error || !data) return json({ error: "sign_failed" }, 500);

    return json({ url: data.signedUrl });
  } catch (e) {
    console.error(e);
    return json({ error: "server_error" }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
