import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface SetLogToday {
  id: string;
  item_id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  notes: string | null;
  logged_at: string;
}

export interface SetLogLast {
  item_id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  date: string;
}

/** Best weight ever logged for the same exercise before today. */
export interface SetLogBest {
  item_id: string;
  weight_kg: number | null;
  reps: number | null;
  date: string;
}

export interface SetLogsResponse {
  today: SetLogToday[];
  last: SetLogLast[];
  best?: SetLogBest[];
}

/** A weight is a personal record only when it beats an earlier logged best. */
export function isPersonalRecord(
  weight: number | null | undefined,
  best: { weight_kg: number | null } | null | undefined,
): boolean {
  if (weight === null || weight === undefined) return false;
  if (!best || best.weight_kg === null || best.weight_kg === undefined) return false;
  return weight > best.weight_kg;
}

/**
 * A set is done once its repetitions are written down. The weight is optional:
 * bodyweight exercises (dead bug, planks) carry no load.
 */
export function isSetComplete(
  set: { reps: number | null } | null | undefined,
): boolean {
  return !!set && set.reps !== null && set.reps !== undefined;
}

/** Parse the prescribed "sets" string into a target row count (1..20). */
export function parseSetsCount(raw: string | undefined | null): number {
  if (!raw) return 0;
  const matches = raw.match(/\d+/g);
  if (!matches || matches.length === 0) return 0;
  const nums = matches.map((m) => parseInt(m, 10)).filter((n) => !isNaN(n));
  const n = Math.max(...nums);
  return Math.min(20, Math.max(1, n));
}

export async function getSetLogsByToken(
  token: string,
  itemIds: string[],
): Promise<SetLogsResponse | null> {
  if (itemIds.length === 0) return { today: [], last: [], best: [] };
  const { data, error } = await supabase.rpc("get_set_logs_by_token" as any, {
    _token: token,
    _item_ids: itemIds,
  });
  if (error) {
    console.error("get_set_logs_by_token", error);
    return null;
  }
  return (data as any) ?? { today: [], last: [], best: [] };
}

export async function logSetByToken(
  token: string,
  itemId: string,
  setNumber: number,
  weightKg: number | null,
  reps: number | null,
  notes?: string | null,
): Promise<{ ok?: boolean; id?: string; error?: string }> {
  const { data, error } = await supabase.rpc("log_set_by_token" as any, {
    _token: token,
    _item_id: itemId,
    _set_number: setNumber,
    _weight_kg: weightKg,
    _reps: reps,
    _notes: notes ?? null,
  });
  if (error) {
    console.error("log_set_by_token", error);
    return { error: error.message };
  }
  return (data as any) ?? {};
}

export async function deleteSetByToken(
  token: string,
  itemId: string,
  setNumber: number,
): Promise<{ ok?: boolean; error?: string }> {
  const { data, error } = await supabase.rpc("delete_set_by_token" as any, {
    _token: token,
    _item_id: itemId,
    _set_number: setNumber,
  });
  if (error) return { error: error.message };
  return (data as any) ?? {};
}

/** Hook: load today's logs + last-time logs for a set of items. */
export function useSetLogs(token: string | undefined, itemIds: string[], enabled: boolean) {
  const [today, setToday] = useState<Map<string, Map<number, SetLogToday>>>(new Map());
  const [last, setLast] = useState<Map<string, SetLogLast[]>>(new Map());
  const [best, setBest] = useState<Map<string, SetLogBest>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const idsKey = itemIds.slice().sort().join(",");
  const inflight = useRef(false);

  const reload = useCallback(async () => {
    if (!token || !enabled || itemIds.length === 0) {
      setLoaded(true);
      return;
    }
    if (inflight.current) return;
    inflight.current = true;
    const res = await getSetLogsByToken(token, itemIds);
    inflight.current = false;
    if (!res) {
      setLoaded(true);
      return;
    }
    const tMap = new Map<string, Map<number, SetLogToday>>();
    for (const row of res.today) {
      if (!tMap.has(row.item_id)) tMap.set(row.item_id, new Map());
      tMap.get(row.item_id)!.set(row.set_number, row);
    }
    const lMap = new Map<string, SetLogLast[]>();
    for (const row of res.last) {
      if (!lMap.has(row.item_id)) lMap.set(row.item_id, []);
      lMap.get(row.item_id)!.push(row);
    }
    for (const arr of lMap.values()) arr.sort((a, b) => a.set_number - b.set_number);
    const bMap = new Map<string, SetLogBest>();
    for (const row of res.best ?? []) bMap.set(row.item_id, row);
    setToday(tMap);
    setLast(lMap);
    setBest(bMap);
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, enabled, idsKey]);

  useEffect(() => {
    reload();
  }, [reload]);

  const setLocal = useCallback(
    (itemId: string, setNumber: number, patch: Partial<SetLogToday> | null) => {
      setToday((prev) => {
        const next = new Map(prev);
        const inner = new Map(next.get(itemId) ?? new Map<number, SetLogToday>());
        if (patch === null) {
          inner.delete(setNumber);
        } else {
          const existing = inner.get(setNumber);
          inner.set(setNumber, {
            id: existing?.id ?? `tmp-${itemId}-${setNumber}`,
            item_id: itemId,
            set_number: setNumber,
            // An explicit null clears the field; only a missing key keeps the old value.
            weight_kg: "weight_kg" in patch ? patch.weight_kg ?? null : existing?.weight_kg ?? null,
            reps: "reps" in patch ? patch.reps ?? null : existing?.reps ?? null,
            notes: patch.notes ?? existing?.notes ?? null,
            logged_at: existing?.logged_at ?? new Date().toISOString(),
          });
        }
        next.set(itemId, inner);
        return next;
      });
    },
    [],
  );

  return { today, last, best, loaded, reload, setLocal };
}

/** Check whether the set-logging beta is enabled for a given client. */
export function isSetLoggingEnabledFor(
  brand: { beta_features?: any } | null | undefined,
  clientName: string | undefined,
): boolean {
  const flag = brand?.beta_features?.set_logging;
  if (!flag) return false;
  if (flag.enabled === true) return true;
  const names: string[] = Array.isArray(flag.beta_client_names) ? flag.beta_client_names : [];
  if (!clientName) return false;
  const target = clientName.trim().toLowerCase();
  return names.some((n) => (n || "").trim().toLowerCase() === target);
}

/** Coach-side: read logs for a given client. */
export async function getSetLogsForCoach(clientId: string, daysBack = 60) {
  const { data, error } = await supabase.rpc("get_set_logs_for_coach" as any, {
    _client_id: clientId,
    _days_back: daysBack,
  });
  if (error) {
    console.error("get_set_logs_for_coach", error);
    return [];
  }
  return (data as any) ?? [];
}

export interface ExerciseHistorySet {
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  notes: string | null;
}
export interface ExerciseHistorySession {
  date: string;
  sets: ExerciseHistorySet[];
  top_weight: number | null;
}
export interface ExerciseHistoryResponse {
  exercise_name: string | null;
  sessions: ExerciseHistorySession[];
}

export async function getExerciseHistoryByToken(
  token: string,
  itemId: string,
  limit = 30,
): Promise<ExerciseHistoryResponse | null> {
  const { data, error } = await supabase.rpc("get_exercise_history_by_token" as any, {
    _token: token,
    _item_id: itemId,
    _limit: limit,
  });
  if (error) {
    console.error("get_exercise_history_by_token", error);
    return null;
  }
  return (data as any) ?? { exercise_name: null, sessions: [] };
}

