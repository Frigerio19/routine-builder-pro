import { supabase } from "@/integrations/supabase/client";

export interface MembershipSubscription {
  id: string;
  client_id: string;
  start_date: string;
  cycle_days: number;
  cycle_mode?: "days" | "monthly_day" | null;
  billing_day?: number | null;
  cycle_label?: string | null;
  amount: number | null;
  currency: string | null;
  notes: string | null;
}

export interface MembershipPayment {
  id: string;
  payment_date: string;
  period_start: string;
  period_end: string;
  amount: number | null;
  currency: string | null;
}

export interface PendingNotification {
  id: string;
  notified_at: string;
  payment_date: string | null;
  method: string;
  reference: string | null;
  status: "pending" | "confirmed" | "rejected";
}

export interface MembershipData {
  enabled_for_client: boolean;
  subscription?: MembershipSubscription | null;
  payments?: MembershipPayment[];
  pending_notification?: PendingNotification | null;
  payment_instructions?: string | null;
  next_due?: string | null;
  due_soon_days?: number | null;
}

export async function getMembershipByToken(token: string): Promise<MembershipData | null> {
  const { data, error } = await supabase.rpc("get_membership_by_token" as any, { _token: token });
  if (error) {
    console.error("get_membership_by_token", error);
    return null;
  }
  if (!data) return null;
  return data as MembershipData;
}

export async function notifyPaymentByToken(
  token: string,
  paymentDate: string | null,
  method: string,
  reference: string | null,
): Promise<{ ok?: boolean; id?: string; error?: string }> {
  const { data, error } = await supabase.rpc("notify_payment_by_token" as any, {
    _token: token,
    _payment_date: paymentDate,
    _method: method,
    _reference: reference,
  });
  if (error) {
    console.error("notify_payment_by_token", error);
    return { error: error.message };
  }
  return (data as any) ?? {};
}

// ─── Coach side ───
export interface PendingNotificationRow {
  id: string;
  user_id: string;
  client_id: string;
  subscription_id: string | null;
  notified_at: string;
  payment_date: string | null;
  method: string;
  reference: string | null;
  status: string;
  rejection_reason: string | null;
}

export async function getPendingPaymentNotifications(): Promise<PendingNotificationRow[]> {
  const { data, error } = await supabase
    .from("payment_notifications" as any)
    .select("*")
    .eq("status", "pending")
    .order("notified_at", { ascending: false });
  if (error) {
    console.error("getPendingPaymentNotifications", error);
    return [];
  }
  return (data as any) ?? [];
}

export async function confirmPaymentNotification(
  notificationId: string,
  confirmedPaymentId: string,
): Promise<void> {
  await supabase
    .from("payment_notifications" as any)
    .update({
      status: "confirmed",
      confirmed_payment_id: confirmedPaymentId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", notificationId);
}

export async function rejectPaymentNotification(
  notificationId: string,
  reason?: string,
): Promise<void> {
  await supabase
    .from("payment_notifications" as any)
    .update({
      status: "rejected",
      rejection_reason: reason || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", notificationId);
}
