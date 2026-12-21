/** Helpers for the guided "Empezar entrenamiento" mode of the client portal. */

export interface StepItem {
  id: string;
  item_type: "exercise" | "text";
  superset_group_id?: string | null;
}

export interface StepBlock<T extends StepItem> {
  id: string;
  name: string;
  items: T[];
}

export interface WorkoutStep<T extends StepItem> {
  blockId: string;
  blockName: string;
  /** Exercises done in this step: one, or several when it is a superset. */
  items: T[];
  /** Coach text notes shown with this step. */
  notes: T[];
  isSuperset: boolean;
}

/**
 * One step per exercise, in routine order. Exercises sharing a superset are a
 * single step (they are done together), wherever they sit in the block. Text
 * notes travel with the exercise that follows them, or with the last one.
 */
export function buildWorkoutSteps<T extends StepItem>(blocks: StepBlock<T>[]): WorkoutStep<T>[] {
  const steps: WorkoutStep<T>[] = [];
  for (const block of blocks) {
    const blockSteps: WorkoutStep<T>[] = [];
    const bySuperset = new Map<string, WorkoutStep<T>>();
    let pendingNotes: T[] = [];
    for (const item of block.items) {
      if (item.item_type !== "exercise") {
        pendingNotes.push(item);
        continue;
      }
      const group = item.superset_group_id || null;
      const existing = group ? bySuperset.get(group) : undefined;
      if (existing) {
        existing.items.push(item);
        existing.isSuperset = true;
        continue;
      }
      const step: WorkoutStep<T> = {
        blockId: block.id,
        blockName: block.name,
        items: [item],
        notes: pendingNotes,
        isSuperset: false,
      };
      pendingNotes = [];
      if (group) bySuperset.set(group, step);
      blockSteps.push(step);
    }
    if (pendingNotes.length) {
      const last = blockSteps[blockSteps.length - 1];
      if (last) last.notes.push(...pendingNotes);
      else blockSteps.push({ blockId: block.id, blockName: block.name, items: [], notes: pendingNotes, isSuperset: false });
    }
    steps.push(...blockSteps);
  }
  return steps;
}

/** Whole seconds between start and end, never negative. */
export function elapsedSeconds(startedAtMs: number, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
}

/** Running clock: "07:05", or "1:02:09" past the hour. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Total time in words: "Menos de 1 min", "52 min", "1 h 05 min". */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return "—";
  const minutes = Math.round(Math.max(0, totalSeconds) / 60);
  if (minutes < 1) return "Menos de 1 min";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")} min`;
}
