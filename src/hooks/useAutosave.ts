import { useEffect, useRef, useState } from "react";
import { WorkoutProgram } from "@/types";
import { saveProgram } from "@/lib/store";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface AutosaveResult {
  status: SaveStatus;
  lastSavedAt: number | null;
  /** Tick used to force re-render of "hace X seg" label */
  tick: number;
}

/**
 * Autosave for the routine builder.
 * - Only saves when `enabled === true` (typically when editing an existing routine).
 * - Debounces 1.5s after last change.
 * - Skips first run (initial load) so we don't save immediately.
 */
export function useAutosave(program: WorkoutProgram | null, enabled: boolean): AutosaveResult {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const timeoutRef = useRef<number | null>(null);
  const skipFirstRef = useRef(true);
  const lastSerializedRef = useRef<string>("");

  useEffect(() => {
    if (!enabled || !program) return;
    if (!program.client_id || !program.name) return;

    const serialized = JSON.stringify(program);
    if (skipFirstRef.current) {
      skipFirstRef.current = false;
      lastSerializedRef.current = serialized;
      return;
    }
    if (serialized === lastSerializedRef.current) return;
    lastSerializedRef.current = serialized;

    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(async () => {
      try {
        setStatus("saving");
        await saveProgram(program);
        setStatus("saved");
        setLastSavedAt(Date.now());
      } catch {
        setStatus("error");
      }
    }, 1500);

    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, [program, enabled]);

  // Tick every 10s so the "hace Xs" label updates
  useEffect(() => {
    const interval = window.setInterval(() => setTick(t => t + 1), 10000);
    return () => window.clearInterval(interval);
  }, []);

  return { status, lastSavedAt, tick };
}

export function formatRelativeTime(ts: number | null): string {
  if (!ts) return "";
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 5) return "ahora";
  if (diff < 60) return `hace ${diff}s`;
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  return `hace ${Math.floor(diff / 3600)} h`;
}
