import { supabase } from "@/integrations/supabase/client";
import { getSessionSafe, UserFacingError } from "./session";
import { BLOCK_COLUMNS, ITEM_COLUMNS, diffRows, signatureMap, type StructureRow } from "./routineDiff";
import { Client, Exercise, WorkoutProgram, WorkoutBlock, WorkoutItem, WorkoutTemplate, BrandSettings, ColumnKey } from "@/types";

// ══════════════════════════════════════
// AUTH
// ══════════════════════════════════════
export async function getCurrentUserId(): Promise<string | null> {
  // Read from the device: asking the server on every read made simultaneous requests fight over the session lock.
  return (await getSessionSafe())?.user.id ?? null;
}

// ══════════════════════════════════════
// BRAND SETTINGS
// ══════════════════════════════════════
const DEFAULT_BRAND: BrandSettings = {
  brand_name: "Julieta Vigano Studio",
  subtitle: "Coaching OS",
  primary_color: "#B5838D",
  secondary_color: "#C4A0B0",
  footer_text: "Diseñado con ♥ por Julieta Vigano Studio",
  show_logo_pdf: true,
  show_subtitle_pdf: true,
};

function normalizeItemsForSupersetVisualOrder(items: WorkoutItem[]): WorkoutItem[] {
  const seenSupersetGroups = new Set<string>();
  const usedItems = new Set<string>();
  const ordered: WorkoutItem[] = [];

  for (const item of items) {
    if (usedItems.has(item.id)) continue;

    if (item.superset_group_id) {
      if (seenSupersetGroups.has(item.superset_group_id)) continue;
      seenSupersetGroups.add(item.superset_group_id);

      const groupItems = items.filter((candidate) => candidate.superset_group_id === item.superset_group_id);
      for (const groupItem of groupItems) {
        if (usedItems.has(groupItem.id)) continue;
        usedItems.add(groupItem.id);
        ordered.push(groupItem);
      }
      continue;
    }

    usedItems.add(item.id);
    ordered.push(item);
  }

  return ordered.map((item, index) => ({ ...item, order_index: index }));
}

export async function getBrandSettings(): Promise<BrandSettings> {
  const userId = await getCurrentUserId();
  if (!userId) return DEFAULT_BRAND;
  const { data } = await supabase.from("brand_settings").select("*").eq("user_id", userId).maybeSingle();
  if (!data) return DEFAULT_BRAND;
  return {
    brand_name: data.brand_name,
    subtitle: data.subtitle,
    logo_url: data.logo_url,
    primary_color: data.primary_color,
    secondary_color: data.secondary_color,
    background_color: data.background_color,
    text_color: data.text_color,
    footer_text: data.footer_text,
    show_logo_pdf: data.show_logo_pdf,
    show_subtitle_pdf: data.show_subtitle_pdf,
    cover_subtitle: (data as any).cover_subtitle,
    website_url: (data as any).website_url,
    muscle_groups: (data as any).muscle_groups ?? undefined,
    exercise_categories: (data as any).exercise_categories ?? undefined,
    payment_instructions: (data as any).payment_instructions ?? undefined,
    beta_features: (data as any).beta_features ?? undefined,
    due_soon_days: (data as any).due_soon_days ?? 7,
    service_plans: (data as any).service_plans ?? [],
  };
}

export async function saveBrandSettings(settings: BrandSettings): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;
  await supabase.from("brand_settings").upsert({
    user_id: userId,
    ...settings,
  }, { onConflict: "user_id" });
}

// ══════════════════════════════════════
// CLIENTS
// ══════════════════════════════════════
export async function getClients(): Promise<Client[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data } = await supabase.from("clients").select("*").eq("user_id", userId).order("created_at", { ascending: false });
  return (data || []).map(row => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    goal: row.goal,
    notes: row.notes,
    status: row.status as "active" | "inactive" | "suspended",
    created_at: row.created_at,
    check_start_date: (row as any).check_start_date ?? null,
  }));
}

export async function getClient(id: string): Promise<Client | undefined> {
  const { data } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  if (!data) return undefined;
  return {
    id: data.id, name: data.name, email: data.email, phone: data.phone,
    goal: data.goal, notes: data.notes, status: data.status as "active" | "inactive" | "suspended",
    created_at: data.created_at,
    check_start_date: (data as any).check_start_date ?? null,
  };
}

export async function saveClient(client: Client): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;
  await supabase.from("clients").upsert({
    id: client.id,
    user_id: userId,
    name: client.name,
    email: client.email || null,
    phone: client.phone || null,
    goal: client.goal,
    notes: client.notes || null,
    status: client.status,
    check_start_date: client.check_start_date || null,
  } as any);
}

/** Actualiza solo la fecha base de checks del cliente. */
export async function updateClientCheckStartDate(clientId: string, date: string | null): Promise<void> {
  await supabase.from("clients").update({ check_start_date: date } as any).eq("id", clientId);
}

export async function deleteClient(id: string): Promise<void> {
  await supabase.from("clients").delete().eq("id", id);
}

// ══════════════════════════════════════
// EXERCISES
// ══════════════════════════════════════
export async function getExercises(): Promise<Exercise[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data } = await supabase.from("exercises").select("*").eq("user_id", userId).order("name");
  return (data || []).map(row => ({
    id: row.id, name: row.name, muscle_group: row.muscle_group, category: row.category,
    description: row.description, youtube_url: row.youtube_url, thumbnail_url: row.thumbnail_url,
    status: row.status as "active" | "inactive",
  }));
}

export async function getExercise(id: string): Promise<Exercise | undefined> {
  const { data } = await supabase.from("exercises").select("*").eq("id", id).maybeSingle();
  if (!data) return undefined;
  return { id: data.id, name: data.name, muscle_group: data.muscle_group, category: data.category, description: data.description, youtube_url: data.youtube_url, thumbnail_url: data.thumbnail_url, status: data.status as "active" | "inactive" };
}

export async function saveExercise(exercise: Exercise): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;
  await supabase.from("exercises").upsert({
    id: exercise.id, user_id: userId, name: exercise.name, muscle_group: exercise.muscle_group,
    category: exercise.category, description: exercise.description || null,
    youtube_url: exercise.youtube_url || null, thumbnail_url: exercise.thumbnail_url || null,
    status: exercise.status,
  });
}

export async function deleteExercise(id: string): Promise<void> {
  await supabase.from("exercises").delete().eq("id", id);
}

// ══════════════════════════════════════
// ROUTINE / TEMPLATE STRUCTURE (blocks + items)
// ══════════════════════════════════════
type StructureKind = "program" | "template";
type SavedStructure = { blocks: Map<string, string>; items: Map<string, string> };
const STRUCTURE_TABLES = {
  program: { blocks: "program_blocks", items: "program_items", parent: "program_id" },
  template: { blocks: "template_blocks", items: "template_items", parent: "template_id" },
} as const;

/** What is stored for each routine/template opened or saved in this tab, so a save can write only the difference. */
const savedStructures = new Map<string, SavedStructure>();
const saveQueues = new Map<string, Promise<void>>();

function rememberStructure(kind: StructureKind, parentId: string, blocks: any[] | null, items: any[] | null) {
  savedStructures.set(`${kind}:${parentId}`, {
    blocks: signatureMap((blocks || []) as StructureRow[], BLOCK_COLUMNS),
    items: signatureMap((items || []) as StructureRow[], ITEM_COLUMNS),
  });
}

/** Runs saves of the same routine/template one after another: two overlapping saves would compare against a half-written state. */
function queueSave(key: string, job: () => Promise<void>): Promise<void> {
  const next = (saveQueues.get(key) ?? Promise.resolve()).catch(() => undefined).then(job);
  saveQueues.set(key, next);
  return next.finally(() => { if (saveQueues.get(key) === next) saveQueues.delete(key); });
}

/**
 * Stores the blocks and items of a routine or template by writing only new or changed rows
 * and deleting only removed ones. Rewriting everything on each autosave exhausted the database's disk budget.
 */
async function syncStructure(
  kind: StructureKind,
  parentId: string,
  blocks: WorkoutBlock[],
  check: (error: { message?: string } | null, step: string) => void,
): Promise<void> {
  const t = STRUCTURE_TABLES[kind];
  const key = `${kind}:${parentId}`;
  const db = supabase as any;

  let saved = savedStructures.get(key);
  if (!saved) {
    const { data: oldBlocks, error: blocksError } = await db.from(t.blocks).select(["id", ...BLOCK_COLUMNS].join(",")).eq(t.parent, parentId);
    check(blocksError, "leer estructura anterior");
    const oldBlockIds = (oldBlocks || []).map((b: any) => b.id);
    const { data: oldItems, error: itemsError } = oldBlockIds.length > 0
      ? await db.from(t.items).select(["id", ...ITEM_COLUMNS].join(",")).in("block_id", oldBlockIds)
      : { data: [], error: null };
    check(itemsError, "leer ejercicios anteriores");
    saved = { blocks: signatureMap(oldBlocks || [], BLOCK_COLUMNS), items: signatureMap(oldItems || [], ITEM_COLUMNS) };
  }

  const blockRows = blocks.map((block) => ({
    id: block.id, [t.parent]: parentId, name: block.name, notes: block.notes || null,
    order_index: block.order_index, block_type: block.block_type || "regular",
  }));
  const itemRows = blocks.flatMap((block) =>
    normalizeItemsForSupersetVisualOrder(block.items).map((item, idx) => ({
      id: item.id, block_id: block.id, item_type: item.item_type,
      exercise_id: item.exercise_id || null, exercise_name: item.exercise_name || null,
      youtube_url: item.youtube_url || null, sets: item.sets || "", reps: item.reps || "",
      rest: item.rest || "", rir: item.rir || null, rpe: item.rpe || null,
      tempo: item.tempo || null, notes: item.notes || null,
      text_content: item.text_content || null, order_index: idx,
      superset_group_id: item.superset_group_id || null,
    })),
  );
  const blockDiff = diffRows(saved.blocks, blockRows, BLOCK_COLUMNS);
  const itemDiff = diffRows(saved.items, itemRows, ITEM_COLUMNS);

  // Until every step succeeds, what is stored is unknown: the next save reads it again.
  savedStructures.delete(key);
  // Blocks first (items point to them), then items (which may move between blocks), and deletions last
  // so removing a block never takes along an item that was moved out of it.
  if (blockDiff.upsert.length > 0) {
    const { error } = await db.from(t.blocks).upsert(blockDiff.upsert);
    check(error, "bloques");
  }
  if (itemDiff.upsert.length > 0) {
    const { error } = await db.from(t.items).upsert(itemDiff.upsert);
    check(error, "ejercicios");
  }
  if (itemDiff.removeIds.length > 0) {
    const { error } = await db.from(t.items).delete().in("id", itemDiff.removeIds);
    check(error, "quitar ejercicios eliminados");
  }
  if (blockDiff.removeIds.length > 0) {
    const { error } = await db.from(t.blocks).delete().in("id", blockDiff.removeIds);
    check(error, "quitar bloques eliminados");
  }
  savedStructures.set(key, { blocks: blockDiff.signatures, items: itemDiff.signatures });
}

// ══════════════════════════════════════
// TEMPLATES (with nested blocks/items)
// ══════════════════════════════════════
export async function getTemplates(): Promise<WorkoutTemplate[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data: templates } = await supabase.from("workout_templates").select("*").eq("user_id", userId).order("created_at", { ascending: false });
  if (!templates || templates.length === 0) return [];

  const templateIds = templates.map(t => t.id);
  const { data: blocks } = await supabase.from("template_blocks").select("*").in("template_id", templateIds).order("order_index");
  const blockIds = (blocks || []).map(b => b.id);
  const { data: items } = blockIds.length > 0
    ? await supabase.from("template_items").select("*").in("block_id", blockIds).order("order_index")
    : { data: [] };

  return templates.map(t => {
    const tBlocks = (blocks || []).filter(b => b.template_id === t.id);
    return {
      id: t.id, name: t.name, objective: t.objective, category: t.category, level: t.level,
      notes: t.notes, status: t.status as "active" | "archived",
      created_at: t.created_at,
      visible_columns: t.visible_columns as ColumnKey[] | undefined,
      blocks: tBlocks.map(b => {
        const bItems = (items || []).filter(i => i.block_id === b.id);
        return {
          id: b.id, program_id: t.id, name: b.name, notes: (b as any).notes ?? undefined, order_index: b.order_index,
          block_type: (b as any).block_type as 'regular' | 'day' | undefined,
          items: bItems.map(mapItemRow),
        };
      }),
    };
  });
}

export async function getTemplate(id: string): Promise<WorkoutTemplate | undefined> {
  const { data: t } = await supabase.from("workout_templates").select("*").eq("id", id).maybeSingle();
  if (!t) return undefined;
  const { data: blocks } = await supabase.from("template_blocks").select("*").eq("template_id", id).order("order_index");
  const blockIds = (blocks || []).map(b => b.id);
  const { data: items } = blockIds.length > 0
    ? await supabase.from("template_items").select("*").in("block_id", blockIds).order("order_index")
    : { data: [] };
  rememberStructure("template", id, blocks, items);
  return {
    id: t.id, name: t.name, objective: t.objective, category: t.category, level: t.level,
    notes: t.notes, status: t.status as "active" | "archived", created_at: t.created_at,
    visible_columns: t.visible_columns as ColumnKey[] | undefined,
    blocks: (blocks || []).map(b => ({
      id: b.id, program_id: t.id, name: b.name, notes: (b as any).notes ?? undefined, order_index: b.order_index,
      block_type: (b as any).block_type as 'regular' | 'day' | undefined,
      items: (items || []).filter(i => i.block_id === b.id).map(mapItemRow),
    })),
  };
}

export function saveTemplate(template: WorkoutTemplate): Promise<void> {
  return queueSave(`template:${template.id}`, () => saveTemplateNow(template));
}

async function saveTemplateNow(template: WorkoutTemplate): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;

  const check = (error: { message?: string } | null, step: string) => {
    if (error) {
      console.error("saveTemplate failed", step, error);
      throw new UserFacingError(`No se pudo guardar la plantilla (${step}). Probá de nuevo.`);
    }
  };

  const { error } = await supabase.from("workout_templates").upsert({
    id: template.id, user_id: userId, name: template.name, objective: template.objective || null,
    category: template.category, level: template.level || null, notes: template.notes || null,
    status: template.status, visible_columns: template.visible_columns || null,
  });
  check(error, "datos de la plantilla");

  await syncStructure("template", template.id, template.blocks, check);
}

export async function deleteTemplate(id: string): Promise<void> {
  savedStructures.delete(`template:${id}`);
  await supabase.from("workout_templates").delete().eq("id", id);
}

export async function duplicateTemplate(id: string): Promise<WorkoutTemplate | null> {
  const original = await getTemplate(id);
  if (!original) return null;
  const { v4: uuid } = await import("uuid");
  const copy: WorkoutTemplate = {
    ...original, id: uuid(), name: `${original.name} (copia)`, created_at: new Date().toISOString(),
    blocks: original.blocks.map(b => ({
      ...b, id: uuid(), items: b.items.map(i => ({ ...i, id: uuid() })),
    })),
  };
  await saveTemplate(copy);
  return copy;
}

// ══════════════════════════════════════
// PROGRAMS (routines, with nested blocks/items)
// ══════════════════════════════════════
/** A routine without its blocks and exercises, for lists and counters. */
export type ProgramSummary = Omit<WorkoutProgram, "blocks">;

/** Routine headers only. Lists and counters must use this: loading every exercise of every routine on each refresh was the heaviest read. */
export async function getProgramSummaries(): Promise<ProgramSummary[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data } = await supabase.from("workout_programs")
    .select("id,client_id,name,objective,notes,cover_text,date,version,is_latest,created_at,updated_at,visible_columns")
    .eq("user_id", userId).order("created_at", { ascending: false });
  return (data || []).map((p: any) => ({
    id: p.id, client_id: p.client_id, name: p.name, objective: p.objective,
    notes: p.notes, cover_text: p.cover_text, date: p.date, version: p.version, is_latest: p.is_latest,
    created_at: p.created_at, updated_at: p.updated_at,
    visible_columns: p.visible_columns as ColumnKey[] | undefined,
  }));
}

export async function getActiveTemplateCount(): Promise<number> {
  const userId = await getCurrentUserId();
  if (!userId) return 0;
  const { count } = await supabase.from("workout_templates").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active");
  return count ?? 0;
}

export async function getProgramsByClient(clientId: string): Promise<WorkoutProgram[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data: programs } = await supabase.from("workout_programs").select("*").eq("user_id", userId).eq("client_id", clientId).order("created_at", { ascending: false });
  if (!programs || programs.length === 0) return [];

  const programIds = programs.map(p => p.id);
  const { data: blocks } = await supabase.from("program_blocks").select("*").in("program_id", programIds).order("order_index");
  const blockIds = (blocks || []).map(b => b.id);
  const { data: items } = blockIds.length > 0
    ? await supabase.from("program_items").select("*").in("block_id", blockIds).order("order_index")
    : { data: [] };

  return programs.map(p => {
    const pBlocks = (blocks || []).filter(b => b.program_id === p.id);
    return {
      id: p.id, client_id: p.client_id, name: p.name, objective: p.objective,
      notes: p.notes, cover_text: (p as any).cover_text, date: p.date, version: p.version, is_latest: p.is_latest,
      created_at: p.created_at, updated_at: (p as any).updated_at,
      visible_columns: p.visible_columns as ColumnKey[] | undefined,
      blocks: pBlocks.map(b => ({
        id: b.id, program_id: p.id, name: b.name, notes: (b as any).notes ?? undefined, order_index: b.order_index,
        block_type: (b as any).block_type as 'regular' | 'day' | undefined,
        items: (items || []).filter(i => i.block_id === b.id).map(mapItemRow),
      })),
    };
  });
}

export async function getProgram(id: string): Promise<WorkoutProgram | undefined> {
  const { data: p } = await supabase.from("workout_programs").select("*").eq("id", id).maybeSingle();
  if (!p) return undefined;
  const { data: blocks } = await supabase.from("program_blocks").select("*").eq("program_id", id).order("order_index");
  const blockIds = (blocks || []).map(b => b.id);
  const { data: items } = blockIds.length > 0
    ? await supabase.from("program_items").select("*").in("block_id", blockIds).order("order_index")
    : { data: [] };
  rememberStructure("program", id, blocks, items);
  return {
    id: p.id, client_id: p.client_id, name: p.name, objective: p.objective,
    notes: p.notes, cover_text: (p as any).cover_text, date: p.date, version: p.version, is_latest: p.is_latest,
    created_at: p.created_at, updated_at: (p as any).updated_at,
    visible_columns: p.visible_columns as ColumnKey[] | undefined,
    blocks: (blocks || []).map(b => ({
      id: b.id, program_id: p.id, name: b.name, notes: (b as any).notes ?? undefined, order_index: b.order_index,
      block_type: (b as any).block_type as 'regular' | 'day' | undefined,
      items: (items || []).filter(i => i.block_id === b.id).map(mapItemRow),
    })),
  };
}

export function saveProgram(program: WorkoutProgram): Promise<void> {
  return queueSave(`program:${program.id}`, () => saveProgramNow(program));
}

async function saveProgramNow(program: WorkoutProgram): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) throw new UserFacingError("Sesión expirada. Volvé a iniciar sesión antes de guardar.");

  const check = (error: { message?: string } | null, step: string) => {
    if (error) {
      console.error("saveProgram failed", step, error);
      throw new UserFacingError(`No se pudo guardar la rutina (${step}). Probá de nuevo.`);
    }
  };

  // Si esta rutina se guarda como activa, desactivar las demás del mismo cliente
  if (program.is_latest) {
    const { error } = await supabase
      .from("workout_programs")
      .update({ is_latest: false })
      .eq("user_id", userId)
      .eq("client_id", program.client_id)
      .eq("is_latest", true)
      .neq("id", program.id);
    check(error, "desactivar otras rutinas");
  }

  const { error: upsertError } = await supabase.from("workout_programs").upsert({
    id: program.id, user_id: userId, client_id: program.client_id,
    name: program.name, objective: program.objective || null, notes: program.notes || null,
    cover_text: program.cover_text || null,
    date: program.date, version: program.version, is_latest: program.is_latest,
    visible_columns: program.visible_columns || null,
  } as any);
  check(upsertError, "datos de la rutina");

  await syncStructure("program", program.id, program.blocks, check);
}

export async function deleteProgram(id: string): Promise<void> {
  savedStructures.delete(`program:${id}`);
  await supabase.from("workout_programs").delete().eq("id", id);
}

export async function setProgramAsActive(programId: string, clientId: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;
  // Desactivar solo la(s) que estén activas (preserva updated_at del historial)
  await supabase
    .from("workout_programs")
    .update({ is_latest: false })
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .eq("is_latest", true);
  // Activar la elegida
  await supabase
    .from("workout_programs")
    .update({ is_latest: true })
    .eq("id", programId)
    .eq("user_id", userId);
}

export async function deactivateAllProgramsForClient(clientId: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;
  // Solo desactiva la activa actual, para que su updated_at marque cuándo se le quitó la estrella
  await supabase
    .from("workout_programs")
    .update({ is_latest: false })
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .eq("is_latest", true);
}

// ══════════════════════════════════════
// PDF EXPORTS
// ══════════════════════════════════════
export async function logPdfExport(programId: string, clientId: string, fileName: string, fileUrl?: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;
  await supabase.from("pdf_exports").insert({
    user_id: userId, program_id: programId, client_id: clientId,
    file_name: fileName, file_url: fileUrl || null,
  });
}

// ══════════════════════════════════════
// HELPERS
// ══════════════════════════════════════
function mapItemRow(row: any): WorkoutItem {
  return {
    id: row.id, block_id: row.block_id, item_type: row.item_type as "exercise" | "text",
    exercise_id: row.exercise_id || "", exercise_name: row.exercise_name || "",
    youtube_url: row.youtube_url || "", sets: row.sets || "", reps: row.reps || "",
    rest: row.rest || "", rir: row.rir || "", rpe: row.rpe || "",
    tempo: row.tempo || "", notes: row.notes || "", text_content: row.text_content || "",
    order_index: row.order_index,
    superset_group_id: row.superset_group_id || undefined,
  };
}

// ══════════════════════════════════════
// CLIENT ACCESS TOKENS (Portal del cliente)
// ══════════════════════════════════════
function generateToken(): string {
  // URL-safe alphabet, no ambiguous chars (no 0/O/1/l/I)
  const alphabet = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  let out = "";
  for (let i = 0; i < arr.length; i++) {
    out += alphabet[arr[i] % alphabet.length];
  }
  return out;
}

export interface ClientAccessToken {
  id: string;
  client_id: string;
  token: string;
  created_at: string;
  revoked_at: string | null;
  last_accessed_at: string | null;
}

export async function getAccessToken(clientId: string): Promise<ClientAccessToken | null> {
  const { data } = await supabase
    .from("client_access_tokens")
    .select("*")
    .eq("client_id", clientId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as ClientAccessToken) ?? null;
}

export async function createAccessToken(clientId: string): Promise<ClientAccessToken | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const existing = await getAccessToken(clientId);
  if (existing) return existing;
  const token = generateToken();
  const { data, error } = await supabase
    .from("client_access_tokens")
    .insert({ client_id: clientId, user_id: userId, token })
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return (data as ClientAccessToken) ?? null;
}

export async function revokeAccessToken(tokenId: string): Promise<void> {
  await supabase
    .from("client_access_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", tokenId);
}

export async function regenerateAccessToken(clientId: string): Promise<ClientAccessToken | null> {
  const existing = await getAccessToken(clientId);
  if (existing) await revokeAccessToken(existing.id);
  return createAccessToken(clientId);
}

export type PortalFetchResult =
  | { data: any }
  | { error: "network" }
  | { error: "not_found" };

/** Distingue caída de red/servidor de un token realmente inválido. */
export function isNetworkLikeError(error: any): boolean {
  if (!error) return false;
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  if (/failed to fetch|networkerror|network error|load failed|timeout|timed out|fetch failed|aborted|502|503|504|521|shutting down|too many connections/.test(msg)) {
    return true;
  }
  // Errores de PostgREST sin código suelen ser fallos de transporte.
  const code = error.code ? String(error.code) : "";
  if (!code) return true;
  return /^5\d\d$/.test(code) || code === "57P03" || code === "08006" || code === "08003";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchProgramByToken(token: string): Promise<PortalFetchResult> {
  const delays = [500, 1500, 3000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    const { data, error } = await supabase.rpc("get_program_by_token" as any, { _token: token });
    if (!error) {
      if (!data) return { error: "not_found" };
      return { data };
    }
    console.error("getProgramByToken", error);
    if (!isNetworkLikeError(error)) return { error: "not_found" };
    if (attempt < delays.length) await sleep(delays[attempt]);
  }
  return { error: "network" };
}

export async function getProgramByToken(token: string): Promise<any | null> {
  const result = await fetchProgramByToken(token);
  return "data" in result ? result.data : null;
}
