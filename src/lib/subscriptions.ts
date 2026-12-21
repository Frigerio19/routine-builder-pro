import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "./store";

export type CycleMode = "days" | "monthly_day";
export type CycleUnit = "month" | "day";

export interface ClientSubscription {
  id: string;
  client_id: string;
  start_date: string; // YYYY-MM-DD
  cycle_days: number;
  amount: number | null;
  currency: string;
  notes: string | null;
  /** "days" = ciclo fijo en días · "monthly_day" = mismo día de cada mes */
  cycle_mode: CycleMode;
  /** Día del mes de cobro cuando cycle_mode === "monthly_day" */
  billing_day: number | null;
  cycle_unit: CycleUnit;
  cycle_count: number;
  due_override_date: string | null;
  due_override_reason: string | null;
  plan_name?: string | null;
  auto_renew_pending?: boolean;
}

/** Plan/servicio preconfigurado en Configuración. */
export interface ServicePlan { id: string; name: string; cycle_unit: CycleUnit; cycle_count: number; amount: number | null }

/** Pagos cuyos períodos se pisan entre sí. */
export function findOverlaps(payments: ClientPayment[]): Array<[ClientPayment, ClientPayment]> {
  const list = [...payments].sort((a, b) => a.period_start.localeCompare(b.period_start));
  const out: Array<[ClientPayment, ClientPayment]> = [];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length && list[j].period_start <= list[i].period_end; j++) out.push([list[i], list[j]]);
  return out;
}

/** Aviso si el monto parece mal cargado (muy bajo o muy distinto al sugerido). */
export function amountWarning(amount: number | null, suggested: number | null, cycles = 1): string | null {
  if (amount === null || isNaN(amount)) return null;
  if (amount < 1000) return `El monto (${amount}) parece muy bajo.`;
  if (suggested && suggested > 0) {
    const exp = suggested * Math.max(1, cycles);
    if (amount < exp * 0.5 || amount > exp * 2) return `El monto difiere mucho del sugerido (${exp.toLocaleString("es-AR")}).`;
  }
  return null;
}

/** Umbral único de "por vencer" (días o menos) para TODAS las pantallas. */
export const DUE_SOON_DAYS = 7;
/** Días de atraso a partir de los cuales se suspende automáticamente. */
export const OVERDUE_SUSPEND_DAYS = 3;

const SUB_COLUMNS =
  "id, client_id, start_date, cycle_days, amount, currency, notes, cycle_mode, billing_day, cycle_unit, cycle_count, due_override_date, due_override_reason, plan_name, auto_renew_pending";

const PAY_COLUMNS = "id, client_id, payment_date, period_start, period_end, amount, currency, notes, created_at, cycles_covered, method, manual_period";

export interface ClientPayment {
  id: string;
  client_id: string;
  payment_date: string;
  period_start: string;
  period_end: string;
  amount: number | null;
  currency: string;
  notes: string | null;
  created_at: string;
  cycles_covered: number;
  method: string;
  manual_period: boolean;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseISODate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

function diffDays(a: Date, b: Date): number {
  const ms =
    new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime() -
    new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round(ms / 86400000);
}

/** Suma meses conservando el día (clamp a fin de mes corto). */
function addMonths(d: Date, months: number): Date {
  const day = d.getDate();
  const r = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(day, lastDay));
  return r;
}

function normalizeSubRow(r: any): ClientSubscription {
  return {
    ...r,
    amount: r.amount !== null && r.amount !== undefined ? Number(r.amount) : null,
    cycle_mode: (r.cycle_mode as CycleMode) ?? "days",
    billing_day: r.billing_day ?? null,
    cycle_unit: (r.cycle_unit as CycleUnit) ?? "month",
    cycle_count: r.cycle_count ?? 1,
    due_override_date: r.due_override_date ?? null,
    due_override_reason: r.due_override_reason ?? null,
  };
}

// ─── Subscription ───
export async function getSubscription(clientId: string): Promise<ClientSubscription | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from("client_subscriptions" as any)
    .select(SUB_COLUMNS)
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();
  if (error || !data) return null;
  return normalizeSubRow(data);
}

export async function upsertSubscription(input: {
  client_id: string;
  start_date: string;
  cycle_days: number;
  amount?: number | null;
  currency?: string;
  notes?: string | null;
  cycle_mode?: CycleMode;
  billing_day?: number | null;
  cycle_unit?: CycleUnit;
  cycle_count?: number;
  due_override_date?: string | null;
  due_override_reason?: string | null;
  plan_name?: string | null;
  auto_renew_pending?: boolean;
}): Promise<ClientSubscription | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const payload = {
    user_id: userId,
    client_id: input.client_id,
    start_date: input.start_date,
    cycle_days: input.cycle_days,
    amount: input.amount ?? null,
    currency: input.currency ?? "ARS",
    notes: input.notes ?? null,
    cycle_mode: input.cycle_mode ?? "days",
    billing_day: input.cycle_mode === "monthly_day" ? input.billing_day ?? null : null,
    cycle_unit: input.cycle_unit ?? "month",
    cycle_count: input.cycle_count ?? 1,
    due_override_date: input.due_override_date ?? null,
    due_override_reason: input.due_override_reason ?? null,
    plan_name: input.plan_name ?? null,
    ...(input.auto_renew_pending !== undefined ? { auto_renew_pending: input.auto_renew_pending } : {}),
  };
  const { data, error } = await supabase
    .from("client_subscriptions" as any)
    .upsert(payload, { onConflict: "client_id" })
    .select(SUB_COLUMNS)
    .single();
  if (error || !data) {
    console.error("upsertSubscription", error);
    return null;
  }
  return normalizeSubRow(data);
}

// ─── Payments ───
export async function getPayments(clientId: string): Promise<ClientPayment[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from("client_payments" as any)
    .select(PAY_COLUMNS)
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return (data as any[]).map((r) => ({
    ...r,
    amount: r.amount !== null ? Number(r.amount) : null,
  }));
}

export async function getAllPayments(): Promise<ClientPayment[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from("client_payments" as any)
    .select(PAY_COLUMNS)
    .eq("user_id", userId)
    .order("payment_date", { ascending: false });
  if (error || !data) return [];
  return (data as any[]).map((r) => ({
    ...r,
    amount: r.amount !== null ? Number(r.amount) : null,
  }));
}

export async function getAllSubscriptions(): Promise<ClientSubscription[]> {
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from("client_subscriptions" as any)
    .select(SUB_COLUMNS)
    .eq("user_id", userId);
  if (error || !data) return [];
  return (data as any[]).map(normalizeSubRow);
}

export async function addPayment(input: {
  client_id: string;
  payment_date: string;
  period_start: string;
  period_end: string;
  amount?: number | null;
  currency?: string;
  notes?: string | null;
}): Promise<ClientPayment | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from("client_payments" as any)
    .insert({
      user_id: userId,
      client_id: input.client_id,
      payment_date: input.payment_date,
      period_start: input.period_start,
      period_end: input.period_end,
      amount: input.amount ?? null,
      currency: input.currency ?? "ARS",
      notes: input.notes ?? null,
    })
    .select(PAY_COLUMNS)
    .single();
  if (error || !data) {
    console.error("addPayment", error);
    return null;
  }
  const r = data as any;
  return { ...r, amount: r.amount !== null ? Number(r.amount) : null };
}

export async function updatePayment(
  id: string,
  input: {
    payment_date?: string;
    period_start?: string;
    period_end?: string;
    amount?: number | null;
    notes?: string | null;
    cycles_covered?: number;
    method?: string;
    manual_period?: boolean;
  },
): Promise<ClientPayment | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from("client_payments" as any)
    .update({
      ...(input.payment_date !== undefined ? { payment_date: input.payment_date } : {}),
      ...(input.period_start !== undefined ? { period_start: input.period_start } : {}),
      ...(input.period_end !== undefined ? { period_end: input.period_end } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.cycles_covered !== undefined ? { cycles_covered: input.cycles_covered } : {}),
      ...(input.method !== undefined ? { method: input.method } : {}),
      ...(input.manual_period !== undefined ? { manual_period: input.manual_period } : {}),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select(PAY_COLUMNS)
    .single();
  if (error || !data) {
    console.error("updatePayment", error);
    return null;
  }
  const r = data as any;
  return { ...r, amount: r.amount !== null ? Number(r.amount) : null };
}

export async function deletePayment(id: string): Promise<void> {
  await supabase.from("client_payments" as any).delete().eq("id", id);
}

/**
 * Registra el pago y, si la clienta estaba suspendida, la reactiva — todo en
 * una sola operación en el servidor. Rechaza períodos duplicados.
 */
export type ConfirmPaymentResult =
  | { ok: true; id: string; reactivated: boolean }
  | { ok: false; error: "duplicate_period" | "invalid_client" | "invalid_period" | "unknown" };

export async function confirmPayment(input: {
  client_id: string;
  payment_date: string;
  period_start: string;
  period_end: string;
  amount?: number | null;
  currency?: string;
  notes?: string | null;
  cycles?: number;
  method?: string;
  manual?: boolean;
}): Promise<ConfirmPaymentResult> {
  const { data, error } = await supabase.rpc("confirm_payment_and_reactivate" as any, {
    _client_id: input.client_id,
    _payment_date: input.payment_date,
    _period_start: input.period_start,
    _period_end: input.period_end,
    _amount: input.amount ?? null,
    _currency: input.currency ?? "ARS",
    _notes: input.notes ?? null,
    _cycles: input.cycles ?? 1,
    _method: input.method ?? "transfer",
    _manual: input.manual ?? false,
  });
  if (error) {
    console.error("confirm_payment_and_reactivate", error);
    return { ok: false, error: "unknown" };
  }
  const r = (data ?? {}) as any;
  if (r.ok) {
    let reactivated = Boolean(r.reactivated);
    if (reactivated) {
      // A payment for an old period can leave her still overdue: the automatic pause applies again, so don't report access as back.
      const [sub, payments] = await Promise.all([getSubscription(input.client_id), getPayments(input.client_id)]);
      if (reactivationBlockedDays(computeStatus(sub, payments)) !== null) {
        await runAutoSuspendForCoach();
        reactivated = false;
      }
    }
    window.dispatchEvent(new Event('coach-data-changed'));
    return { ok: true, id: r.id, reactivated };
  }
  const known = ["duplicate_period", "invalid_client", "invalid_period"];
  return { ok: false, error: known.includes(r.error) ? r.error : "unknown" };
}

// ─── Status calculation (fecha ancla) ───
export type PaymentStatus = "active" | "due_soon" | "overdue" | "no_subscription";

export interface SubscriptionStatus {
  status: PaymentStatus;
  nextDueDate: Date | null;
  daysUntilDue: number | null;
  lastPaidUntil: Date | null;
  cycleDays: number;
  hasPayments: boolean;
  /** Ciclos pagados desde la fecha ancla. */
  cyclesPaid: number;
  /** true si el vencimiento fue fijado a mano. */
  manualOverride: boolean;
}

let dueSoonDays = DUE_SOON_DAYS;
/** Umbral configurable de "por vencer" (desde Configuración). */
export function setDueSoonDays(n: number | null | undefined) {
  if (typeof n === "number" && n >= 0 && n <= 60) dueSoonDays = n;
}
export function getDueSoonDays() { return dueSoonDays; }

/** Ancla + n ciclos. Mensual: mismo día, recortado a fin de mes, siempre calculado desde la ancla. */
export function addCycles(anchor: Date, unit: CycleUnit, count: number, n: number): Date {
  if (unit === "day") return addDays(anchor, count * n);
  return addMonths(anchor, count * n);
}

function subUnit(sub: ClientSubscription): { unit: CycleUnit; count: number } {
  return { unit: sub.cycle_unit ?? "month", count: Math.max(1, sub.cycle_count ?? 1) };
}

/** Ciclos pagados desde la ancla (pagos normales con período desde la ancla). */
export function cyclesPaidSinceAnchor(sub: ClientSubscription, payments: ClientPayment[]): number {
  return payments
    .filter((p) => !p.manual_period && p.period_start >= sub.start_date)
    .reduce((acc, p) => acc + (p.cycles_covered || 1), 0);
}

/** Vencimiento calculado SIN override manual (sirve para previsualizar cambios). */
export function computeAnchoredDue(sub: ClientSubscription, payments: ClientPayment[]): Date {
  const { unit, count } = subUnit(sub);
  const end = coveredEnd(sub, payments);
  return end ? addDays(parseISODate(end), 1) : addCycles(parseISODate(sub.start_date), unit, count, 1);
}

function coveredEnd(sub: ClientSubscription, payments: ClientPayment[]): string | null {
  return payments.filter((p) => p.period_end >= sub.start_date)
    .reduce<string | null>((end, p) => !end || p.period_end > end ? p.period_end : end, null);
}

/** Advance only new coverage; retain the anchor day through short months. */
function advanceCoverage(start: Date, sub: ClientSubscription, cycles: number): Date {
  const { unit, count } = subUnit(sub);
  if (unit === "day") return addDays(start, count * cycles);
  const anchorDay = parseISODate(sub.start_date).getDate();
  const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const target = addMonths(start, count * cycles);
  if (start.getDate() === Math.min(anchorDay, lastDay)) {
    target.setDate(Math.min(anchorDay, new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()));
  }
  return target;
}

/** Infer historical labels from stored dates, never from the client's current plan. */
export function paymentCoverageCycle(p: ClientPayment): { cycle_unit: CycleUnit; cycle_count: number } {
  const start = parseISODate(p.period_start);
  const end = addDays(parseISODate(p.period_end), 1);
  const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  if (months > 0 && Math.abs(diffDays(addMonths(start, months), end)) <= 3)
    return { cycle_unit: "month", cycle_count: months };
  return { cycle_unit: "day", cycle_count: diffDays(end, start) };
}

/** ÚNICA fuente de verdad del estado de una asesoría. */
export function computeStatus(
  sub: ClientSubscription | null,
  payments: ClientPayment[],
  today: Date = new Date(),
): SubscriptionStatus {
  if (!sub) {
    return { status: "no_subscription", nextDueDate: null, daysUntilDue: null, lastPaidUntil: null, cycleDays: 30, hasPayments: false, cyclesPaid: 0, manualOverride: false };
  }
  const cyclesPaid = cyclesPaidSinceAnchor(sub, payments);
  const manualOverride = Boolean(sub.due_override_date);
  const nextDue = sub.due_override_date ? parseISODate(sub.due_override_date) : computeAnchoredDue(sub, payments);
  const daysUntilDue = diffDays(nextDue, today);
  let status: PaymentStatus;
  if (daysUntilDue < 0) status = "overdue";
  else if (daysUntilDue <= dueSoonDays) status = "due_soon";
  else status = "active";
  return {
    status,
    nextDueDate: nextDue,
    daysUntilDue,
    lastPaidUntil: payments.length ? addDays(nextDue, -1) : null,
    cycleDays: sub.cycle_days,
    hasPayments: payments.length > 0,
    cyclesPaid,
    manualOverride,
  };
}

/** Período que cubrirá el próximo pago de `cycles` ciclos (anclado). */
export function computeNextPeriod(
  sub: ClientSubscription,
  payments: ClientPayment[],
  cycles: number = 1,
): { period_start: string; period_end: string; next_due: string } {
  const end = coveredEnd(sub, payments);
  const c = Math.max(1, cycles || 1);
  const start = end ? addDays(parseISODate(end), 1) : parseISODate(sub.start_date);
  const nextDue = advanceCoverage(start, sub, c);
  return { period_start: toISODate(start), period_end: toISODate(addDays(nextDue, -1)), next_due: toISODate(nextDue) };
}

export function cycleLabel(sub: Pick<ClientSubscription, "cycle_unit" | "cycle_count">): string {
  if (sub.cycle_unit === "day") return `Cada ${sub.cycle_count} días`;
  const m: Record<number, string> = { 1: "Mensual", 2: "Bimestral", 3: "Trimestral", 6: "Semestral", 12: "Anual" };
  return m[sub.cycle_count] ?? `Cada ${sub.cycle_count} meses`;
}

// ─── Suspension ───
/** Same threshold as `auto_suspend_if_overdue` in the database. */
export const AUTO_SUSPEND_AFTER_DAYS = 3;

/**
 * Days overdue when giving access back cannot last: the automatic pause would
 * suspend the client again right away. Null when a plain reactivation holds.
 */
export function reactivationBlockedDays(status: Pick<SubscriptionStatus, "daysUntilDue">): number | null {
  if (status.daysUntilDue === null) return null;
  const overdue = -status.daysUntilDue;
  return overdue >= AUTO_SUSPEND_AFTER_DAYS ? overdue : null;
}

export async function runAutoSuspendForCoach(): Promise<number> {
  const { data, error } = await supabase.rpc("run_auto_suspend_for_coach" as any);
  if (error) {
    console.error("run_auto_suspend_for_coach", error);
    return 0;
  }
  return (data as number) ?? 0;
}

export async function suspendClient(clientId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("suspend_client" as any, { _client_id: clientId });
  if (error) { console.error("suspend_client", error); return false; }
  return Boolean(data);
}

export async function reactivateClient(clientId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("reactivate_client" as any, { _client_id: clientId });
  if (error) { console.error("reactivate_client", error); return false; }
  return Boolean(data);
}

export { toISODate, parseISODate };

// ─── Registro de cambios ───
export interface SubscriptionChange {
  id: string; field: string; old_value: string | null; new_value: string | null; reason: string | null; created_at: string;
}
export async function logSubscriptionChange(clientId: string, field: string, oldValue: unknown, newValue: unknown, reason?: string | null) {
  const userId = await getCurrentUserId();
  if (!userId) return;
  const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
  if (str(oldValue) === str(newValue)) return;
  await supabase.from("subscription_changes" as any).insert({
    user_id: userId, client_id: clientId, field, old_value: str(oldValue), new_value: str(newValue), reason: reason ?? null,
  });
}
export async function getSubscriptionChanges(clientId: string): Promise<SubscriptionChange[]> {
  const { data } = await supabase.from("subscription_changes" as any).select("id, field, old_value, new_value, reason, created_at")
    .eq("client_id", clientId).order("created_at", { ascending: false }).limit(50);
  return (data as any) ?? [];
}

