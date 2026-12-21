import { supabase } from '@/integrations/supabase/client';

export type CoachAlert = {
  id: string; client_id: string | null; kind: string; title: string; body: string;
  occurred_at: string; read_at: string | null; resolved_at: string | null;
};

/** The server already recomputes alerts every hour; an open tab asks for a recompute at most this often. */
const ALERT_RECOMPUTE_MIN_MS = 5 * 60_000;
let lastRecomputeAt = 0;
let inFlight: Promise<CoachAlert[]> | null = null;

// A change made in the app (payment, pause, routine) can create or close alerts: recompute on the next read.
if (typeof window !== 'undefined') window.addEventListener('coach-data-changed', () => { lastRecomputeAt = 0; inFlight = null; });

async function loadCoachAlerts(): Promise<CoachAlert[]> {
  if (Date.now() - lastRecomputeAt >= ALERT_RECOMPUTE_MIN_MS) {
    const { error: refreshError } = await supabase.rpc('refresh_my_coach_alerts');
    if (refreshError) throw refreshError;
    lastRecomputeAt = Date.now();
  }
  const { data, error } = await supabase.from('coach_alerts').select('id,client_id,kind,title,body,occurred_at,read_at,resolved_at').order('occurred_at', { ascending: false }).limit(200);
  if (error) throw error;
  return data ?? [];
}

/** The bell and the panel ask at the same moment; they share one request. */
export function getCoachAlerts(): Promise<CoachAlert[]> {
  if (!inFlight) {
    const request = loadCoachAlerts().finally(() => { if (inFlight === request) inFlight = null; });
    inFlight = request;
  }
  return inFlight;
}

export async function readCoachAlerts(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase.from('coach_alerts').update({ read_at: new Date().toISOString() }).in('id', ids);
  if (error) throw error;
  inFlight = null;
}