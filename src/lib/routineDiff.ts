/** A row of a routine or template as it is written to the database. */
export type StructureRow = { id: string } & Record<string, unknown>;

export const BLOCK_COLUMNS = ["name", "notes", "order_index", "block_type"] as const;
export const ITEM_COLUMNS = [
  "block_id", "item_type", "exercise_id", "exercise_name", "youtube_url", "sets", "reps", "rest",
  "rir", "rpe", "tempo", "notes", "text_content", "order_index", "superset_group_id",
] as const;

/** Stable fingerprint of a row's stored values, used to tell whether it changed. */
export function rowSignature(row: Record<string, unknown>, columns: readonly string[]): string {
  return JSON.stringify(columns.map((c) => row[c] ?? null));
}

export function signatureMap(rows: StructureRow[], columns: readonly string[]): Map<string, string> {
  return new Map(rows.map((r) => [r.id, rowSignature(r, columns)]));
}

/**
 * Compares what is stored (`saved`, id -> signature) with what should be stored (`next`):
 * only new or changed rows are written and only rows that disappeared are deleted.
 */
export function diffRows<T extends StructureRow>(
  saved: Map<string, string>,
  next: T[],
  columns: readonly string[],
): { upsert: T[]; removeIds: string[]; signatures: Map<string, string> } {
  const signatures = signatureMap(next, columns);
  const upsert = next.filter((r) => saved.get(r.id) !== signatures.get(r.id));
  const removeIds = [...saved.keys()].filter((id) => !signatures.has(id));
  return { upsert, removeIds, signatures };
}
