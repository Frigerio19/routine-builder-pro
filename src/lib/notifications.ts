import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "./store";

export type TargetType = "all" | "client" | "clients";

export interface NotificationLog {
  id: string;
  user_id: string;
  title: string;
  body: string;
  target_type: string;
  target_client_ids: string[];
  total_subs: number;
  delivered: number;
  failed: number;
  removed: number;
  recipients: Array<{
    client_id: string;
    client_name: string;
    devices: number;
    delivered: number;
    failed: number;
    status: "delivered" | "failed" | "no_device";
  }>;
  status: string;
  source: string;
  rule_id: string | null;
  scheduled_id: string | null;
  sent_at: string;
  created_at: string;
}

export interface ScheduledNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  target_type: string;
  target_client_ids: string[];
  scheduled_at: string;
  status: string;
  log_id: string | null;
  error: string | null;
  created_at: string;
}

export interface AutoNotificationRule {
  id: string;
  user_id: string;
  name: string;
  trigger_type: "days_before_due" | "on_due_date" | "days_after_due";
  days_offset: number;
  send_hour: number;
  title: string;
  body: string;
  enabled: boolean;
  last_run_at: string | null;
}

// ─── Send push (with logging) ───
export async function sendPushNow(opts: {
  userId: string;
  title: string;
  body: string;
  targetType: TargetType;
  clientIds: string[]; // when targetType === "all", may be empty
}): Promise<{ ok: boolean; sent: number; failed: number; recipients?: any[]; log_id?: string }> {
  const target =
    opts.targetType === "all"
      ? { type: "all_clients_of_coach", user_id: opts.userId }
      : opts.clientIds.length === 1
        ? { type: "client", client_id: opts.clientIds[0] }
        : { type: "clients", client_ids: opts.clientIds };

  const { data, error } = await supabase.functions.invoke("send-push", {
    body: {
      target,
      payload: { title: opts.title, body: opts.body, tag: `manual-${Date.now()}` },
      log_user_id: opts.userId,
      source: "manual",
    },
  });
  if (error) throw error;
  return data as any;
}

// ─── Scheduled ───
export async function scheduleNotification(opts: {
  userId: string;
  title: string;
  body: string;
  targetType: TargetType;
  clientIds: string[];
  scheduledAt: Date;
}): Promise<ScheduledNotification | null> {
  const { data, error } = await supabase.from("scheduled_notifications" as any).insert({
    user_id: opts.userId,
    title: opts.title,
    body: opts.body,
    target_type: opts.targetType,
    target_client_ids: opts.targetType === "all" ? [] : opts.clientIds,
    scheduled_at: opts.scheduledAt.toISOString(),
    status: "pending",
  }).select("*").single();
  if (error) { console.error(error); return null; }
  return data as any;
}

export async function listScheduled(): Promise<ScheduledNotification[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const { data } = await supabase.from("scheduled_notifications" as any)
    .select("*").eq("user_id", uid).order("scheduled_at", { ascending: true });
  return (data as any[]) || [];
}

export async function cancelScheduled(id: string): Promise<void> {
  await supabase.from("scheduled_notifications" as any)
    .update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", id);
}

// ─── Logs ───
export async function listNotificationLogs(limit = 50): Promise<NotificationLog[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const { data } = await supabase.from("notification_logs" as any)
    .select("*").eq("user_id", uid)
    .order("sent_at", { ascending: false })
    .limit(limit);
  return (data as any[]) || [];
}

/** Reenvía solo a destinatarios que fallaron o no tenían dispositivos. */
export async function resendToFailed(log: NotificationLog, userId: string) {
  const failedClients = (log.recipients || [])
    .filter(r => r.status !== "delivered")
    .map(r => r.client_id);
  if (failedClients.length === 0) return { ok: true, sent: 0, failed: 0 };
  return await sendPushNow({
    userId,
    title: log.title,
    body: log.body,
    targetType: "clients",
    clientIds: failedClients,
  });
}

// ─── Push availability per client ───
export async function getClientsWithPush(): Promise<Set<string>> {
  const uid = await getCurrentUserId();
  if (!uid) return new Set();
  // Subscriptions linked to clients owned by this coach
  const { data: cs } = await supabase.from("clients").select("id").eq("user_id", uid);
  const ids = (cs || []).map((c: any) => c.id);
  if (ids.length === 0) return new Set();
  const { data: subs } = await supabase.from("push_subscriptions" as any)
    .select("client_id").in("client_id", ids);
  return new Set(((subs as any[]) || []).map(s => s.client_id).filter(Boolean));
}

// ─── Auto rules ───
export async function listAutoRules(): Promise<AutoNotificationRule[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const { data } = await supabase.from("auto_notification_rules" as any)
    .select("*").eq("user_id", uid).order("created_at", { ascending: false });
  return (data as any[]) || [];
}

export async function upsertAutoRule(rule: Partial<AutoNotificationRule> & { user_id: string }): Promise<AutoNotificationRule | null> {
  const payload = {
    ...rule,
    updated_at: new Date().toISOString(),
  };
  const q = rule.id
    ? supabase.from("auto_notification_rules" as any).update(payload).eq("id", rule.id).select("*").single()
    : supabase.from("auto_notification_rules" as any).insert(payload).select("*").single();
  const { data, error } = await q;
  if (error) { console.error(error); return null; }
  return data as any;
}

export async function deleteAutoRule(id: string): Promise<void> {
  await supabase.from("auto_notification_rules" as any).delete().eq("id", id);
}
