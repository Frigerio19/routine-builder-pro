import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "./store";

export interface ProgressEntry {
  id: string;
  date: string;
  weight_kg: number | null;
  notes: string | null;
  photo_paths: string[];
  created_at: string;
}

// ─── Coach side ───
export async function getProgressByClient(clientId: string): Promise<ProgressEntry[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from("client_progress")
    .select("id, date, weight_kg, notes, photo_paths, created_at")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    console.error("getProgressByClient", error);
    return [];
  }
  return (data || []).map((r: any) => ({
    ...r,
    weight_kg: r.weight_kg !== null ? Number(r.weight_kg) : null,
    photo_paths: r.photo_paths || [],
  }));
}

export async function deleteProgressEntry(id: string, photoPaths: string[]): Promise<void> {
  if (photoPaths.length) {
    await supabase.storage.from("progress-photos").remove(photoPaths);
  }
  await supabase.from("client_progress").delete().eq("id", id);
}

/** URL firmada (válida 1h) para mostrar fotos privadas en el panel del coach. */
export async function getSignedPhotoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from("progress-photos")
    .createSignedUrl(path, 3600);
  if (error) {
    console.error("getSignedPhotoUrl", error);
    return null;
  }
  return data?.signedUrl ?? null;
}

export async function getSignedPhotoUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data, error } = await supabase.storage
    .from("progress-photos")
    .createSignedUrls(paths, 3600);
  if (error) return [];
  return (data || []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

// ─── Client portal side (token-based) ───
export async function getProgressByToken(token: string): Promise<ProgressEntry[]> {
  const { data, error } = await supabase.rpc("get_progress_by_token" as any, {
    _token: token,
  });
  if (error || !data) return [];
  return (data as any[]).map((r) => ({
    ...r,
    weight_kg: r.weight_kg !== null ? Number(r.weight_kg) : null,
    photo_paths: r.photo_paths || [],
  }));
}

export async function insertProgressByToken(
  token: string,
  weightKg: number | null,
  notes: string,
  photoPaths: string[],
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.rpc("insert_progress_by_token" as any, {
    _token: token,
    _weight_kg: weightKg,
    _notes: notes,
    _photo_paths: photoPaths,
  });
  if (error) return { ok: false, error: error.message };
  if (data && (data as any).error) return { ok: false, error: (data as any).error };
  return { ok: true };
}

export async function updateProgressByToken(
  token: string,
  entryId: string,
  weightKg: number | null,
  notes: string,
  photoPaths: string[],
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.rpc("update_progress_by_token" as any, {
    _token: token,
    _entry_id: entryId,
    _weight_kg: weightKg,
    _notes: notes,
    _photo_paths: photoPaths,
  });
  if (error) return { ok: false, error: error.message };
  if (data && (data as any).error) return { ok: false, error: (data as any).error };
  return { ok: true };
}

export async function deleteProgressByToken(
  token: string,
  entryId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.rpc("delete_progress_by_token" as any, {
    _token: token,
    _entry_id: entryId,
  });
  if (error) return { ok: false, error: error.message };
  if (data && (data as any).error) return { ok: false, error: (data as any).error };
  return { ok: true };
}

/** Sube una foto vía edge function (alumno con token). Comprime client-side antes. */
export async function uploadProgressPhotoByToken(
  token: string,
  file: File,
): Promise<string | null> {
  const compressed = await compressImage(file, 1200, 0.78);
  const b64 = await blobToBase64(compressed);
  const url = `https://ozwyxpffmpoupvgaqjij.supabase.co/functions/v1/upload-progress-photo`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        file_b64: b64,
        mime: "image/jpeg",
        ext: "jpg",
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.path ?? null;
  } catch (e) {
    console.error("uploadProgressPhotoByToken", e);
    return null;
  }
}

/** URL firmada para el alumno (vía edge function… pero como las fotos son visibles
 *  para él en su sesión, generamos URLs firmadas directamente vía RPC público).
 *  Como simplificación, usamos signed URLs creadas server-side por edge function.
 *  Para el MVP: el bucket es privado, así que el alumno también necesita signed URLs.
 *  Devolvemos signed URLs vía edge fn `sign-progress-photo`.
 */
export async function signPhotoByToken(token: string, path: string): Promise<string | null> {
  const url = `https://ozwyxpffmpoupvgaqjij.supabase.co/functions/v1/sign-progress-photo`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, path }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.url ?? null;
  } catch {
    return null;
  }
}

// ─── helpers ───
async function compressImage(file: File, maxDim: number, quality: number): Promise<Blob> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  let { width, height } = img;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, width, height);
  return await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), "image/jpeg", quality),
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const result = r.result as string;
      resolve(result.split(",")[1]); // strip data:...;base64,
    };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

/** "Hace X días" desde la última carga. null si nunca. */
export function daysSinceLast(entries: ProgressEntry[]): number | null {
  if (!entries.length) return null;
  const last = new Date(entries[0].date);
  const diff = Date.now() - last.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}
