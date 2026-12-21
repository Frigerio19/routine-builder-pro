import { supabase } from "@/integrations/supabase/client";

export interface SessionRow {
  id: string;
  block_id: string;
  day_name: string | null;
  week_number: number;
  completed_at: string;
}

export interface DayBlockRef {
  id: string;
  name: string;
  order_index: number;
}

export interface SessionsData {
  program_id: string | null;
  sessions: SessionRow[];
  day_blocks: DayBlockRef[];
  current_week: number;
  completed_block_ids_this_week: string[];
  last_session: SessionRow | null;
}

export async function getSessionsByToken(token: string): Promise<SessionsData | null> {
  const { data, error } = await supabase.rpc("get_sessions_by_token" as any, { _token: token });
  if (error) {
    console.error("get_sessions_by_token", error);
    return null;
  }
  if (!data) return null;
  return data as SessionsData;
}

export async function completeDayByToken(
  token: string,
  blockId: string,
): Promise<{ ok?: boolean; week?: number; already?: boolean; error?: string }> {
  const { data, error } = await supabase.rpc("complete_day_by_token" as any, {
    _token: token,
    _block_id: blockId,
  });
  if (error) {
    console.error("complete_day_by_token", error);
    return { error: error.message };
  }
  return (data as any) ?? {};
}

export async function uncompleteDayByToken(
  token: string,
  blockId: string,
): Promise<{ ok?: boolean; deleted?: number; error?: string }> {
  const { data, error } = await supabase.rpc("uncomplete_day_by_token" as any, {
    _token: token,
    _block_id: blockId,
  });
  if (error) {
    console.error("uncomplete_day_by_token", error);
    return { error: error.message };
  }
  return (data as any) ?? {};
}

/** Finish a guided workout: marks the day done and stores its total time and the client's comment. */
export async function finishWorkoutByToken(
  token: string,
  blockId: string,
  durationSeconds: number | null,
  feedback: string | null,
): Promise<{ ok?: boolean; week?: number; already?: boolean; error?: string }> {
  const { data, error } = await supabase.rpc("finish_workout_by_token" as any, {
    _token: token,
    _block_id: blockId,
    _duration_seconds: durationSeconds,
    _feedback: feedback,
  });
  if (error) {
    console.error("finish_workout_by_token", error);
    return { error: error.message };
  }
  return (data as any) ?? {};
}

export interface CoachSessionRow {
  id: string;
  day_name: string | null;
  week_number: number;
  completed_at: string;
  duration_seconds: number | null;
  feedback: string | null;
}

/** Coach-side: the latest finished workouts of one client. */
export async function getSessionsForCoach(clientId: string): Promise<CoachSessionRow[]> {
  const { data, error } = await supabase
    .from("workout_sessions")
    .select("id,day_name,week_number,completed_at,duration_seconds,feedback")
    .eq("client_id", clientId)
    .order("completed_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as CoachSessionRow[];
}
