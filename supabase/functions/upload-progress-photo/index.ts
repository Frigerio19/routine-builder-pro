// Edge function para que el alumno suba fotos de progreso usando solo su token.
// Recibe: { token, file_b64, mime, ext } → devuelve { path }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BYTES = 1_500_000; // 1.5 MB ya comprimido
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { token, file_b64, mime, ext } = body ?? {};

    if (typeof token !== "string" || token.length < 6) {
      return json({ error: "invalid_token" }, 400);
    }
    if (typeof file_b64 !== "string" || !file_b64.length) {
      return json({ error: "missing_file" }, 400);
    }
    if (!ALLOWED_MIME.includes(mime)) {
      return json({ error: "invalid_mime" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Validar token y resolver user_id + client_id
    const { data: tokenRow, error: tErr } = await supabase
      .from("client_access_tokens")
      .select("user_id, client_id, revoked_at")
      .eq("token", token)
      .maybeSingle();

    if (tErr || !tokenRow || tokenRow.revoked_at) {
      return json({ error: "invalid_token" }, 401);
    }

    // Decodificar base64
    const bin = Uint8Array.from(atob(file_b64), (c) => c.charCodeAt(0));
    if (bin.byteLength > MAX_BYTES) {
      return json({ error: "file_too_large" }, 413);
    }

    const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
    const filename = `${crypto.randomUUID()}.${safeExt}`;
    const path = `${tokenRow.user_id}/${tokenRow.client_id}/${filename}`;

    const { error: upErr } = await supabase.storage
      .from("progress-photos")
      .upload(path, bin, { contentType: mime, upsert: false });

    if (upErr) {
      console.error("upload error", upErr);
      return json({ error: "upload_failed" }, 500);
    }

    return json({ path });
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
