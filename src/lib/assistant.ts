import { format } from "date-fns";
import { es } from "date-fns/locale";
import { getSessionSafe, UserFacingError } from "./session";
import { getClients, getProgramSummaries } from "./store";
import { membershipBucket } from "./coach-control";
import {
  amountWarning,
  computeNextPeriod,
  computeStatus,
  confirmPayment,
  getAllPayments,
  getAllSubscriptions,
  getPayments,
  getSubscription,
  logSubscriptionChange,
  parseISODate,
  reactivateClient,
  reactivationBlockedDays,
  suspendClient,
  toISODate,
  upsertSubscription,
} from "./subscriptions";

export type AssistantAction = "suspend" | "reactivate" | "register_payment";

export type AssistantPart =
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; state: "running" | "done" | "error"; input: unknown }
  | {
      type: "proposal";
      id: string;
      action: AssistantAction;
      client_id: string;
      client_name: string;
      amount: number | null;
      status: "pending" | "done" | "cancelled" | "failed";
      /** Reactivate by restarting the billing cycle today, as the client's file offers. */
      restart?: boolean;
      result?: string;
    };

export type ProposalPart = Extract<AssistantPart, { type: "proposal" }>;

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  parts: AssistantPart[];
}

const BUCKET_LABEL: Record<string, string> = {
  active: "al día",
  due_soon: "por vencer",
  overdue: "vencida",
  suspended: "suspendida",
  inactive: "inactiva",
  no_subscription: "sin asesoría",
};

/** What the assistant knows about every client. Statuses come from computeStatus, like every screen. */
export async function buildCoachSnapshot(brandName: string) {
  const [clients, programs, subs, payments] = await Promise.all([
    getClients(),
    getProgramSummaries(),
    getAllSubscriptions(),
    getAllPayments(),
  ]);
  return {
    hoy: format(new Date(), "EEEE d 'de' MMMM 'de' yyyy", { locale: es }),
    marca: brandName,
    clientas: clients.map((c) => {
      const sub = subs.find((s) => s.client_id === c.id) ?? null;
      const status = computeStatus(sub, payments.filter((p) => p.client_id === c.id));
      const routine = programs.find((p) => p.client_id === c.id && p.is_latest);
      return {
        id: c.id,
        nombre: c.name,
        estado: BUCKET_LABEL[membershipBucket(c, status)] ?? "sin asesoría",
        plan: sub?.plan_name ?? null,
        precio: sub?.amount ?? null,
        vence: status.nextDueDate ? toISODate(status.nextDueDate) : null,
        dias_para_vencer: status.daysUntilDue,
        rutina: routine?.name ?? null,
      };
    }),
  };
}

const fmtDay = (iso: string) => format(parseISODate(iso), "d MMM yyyy", { locale: es });
const money = (n: number) => `$${n.toLocaleString("es-AR")}`;

const today = () => parseISODate(toISODate(new Date()));

/** Days overdue that make the automatic pause undo a plain reactivation, and whether one payment would fix it. */
async function reactivationBlock(clientId: string) {
  const [sub, payments] = await Promise.all([getSubscription(clientId), getPayments(clientId)]);
  const days = reactivationBlockedDays(computeStatus(sub, payments));
  if (!sub || days === null) return null;
  const afterPayment = parseISODate(computeNextPeriod(sub, payments, 1).next_due);
  const stillBlocked = reactivationBlockedDays({ daysUntilDue: Math.round((afterPayment.getTime() - today().getTime()) / 86400000) }) !== null;
  const restarted = computeStatus({ ...sub, start_date: toISODate(new Date()), due_override_date: null, due_override_reason: null }, payments);
  return { sub, days, onePaymentIsEnough: !stillBlocked, dueAfterRestart: restarted.nextDueDate };
}

export interface ProposalPreview {
  detail: string;
  warning: string | null;
  blocked: boolean;
  /** Set when a plain reactivation would not last: the ways out the card offers instead. */
  overdue?: { canPay: boolean };
}

/** What confirming a proposal will do, in the coach's words. */
export async function previewProposal(p: ProposalPart): Promise<ProposalPreview> {
  if (p.action === "suspend") return { detail: "Se pausa su acceso a la app hasta que la reactives.", warning: null, blocked: false };
  if (p.action === "reactivate") {
    const block = await reactivationBlock(p.client_id);
    if (!block) return { detail: "Vuelve a tener acceso a la app y a su última rutina.", warning: null, blocked: false };
    const due = block.dueAfterRestart ? ` y su próximo vencimiento pasa a ser el ${fmtDay(toISODate(block.dueAfterRestart))}` : "";
    return {
      detail: `Tiene el pago vencido hace ${block.days} días: si solo le devolvés el acceso, se vuelve a pausar sola. Podés reiniciar su ciclo desde hoy (vuelve a tener acceso${due})${block.onePaymentIsEnough ? " o registrar el pago que debe" : ""}.`,
      warning: null,
      blocked: true,
      overdue: { canPay: block.onePaymentIsEnough },
    };
  }
  const sub = await getSubscription(p.client_id);
  if (!sub) return { detail: "Todavía no tiene una asesoría cargada. Cargala en su ficha antes de registrar el pago.", warning: null, blocked: true };
  const payments = await getPayments(p.client_id);
  const period = computeNextPeriod(sub, payments, 1);
  const amount = p.amount ?? sub.amount ?? null;
  const block = await reactivationBlock(p.client_id);
  const lapsed = block && !block.onePaymentIsEnough
    ? `Este pago cubre un período viejo: seguiría vencida y se volvería a pausar. Para reactivarla, pedí «reactivá a ${p.client_name}» y reiniciá su ciclo desde hoy.`
    : null;
  return {
    detail: `${amount !== null ? money(amount) : "Sin monto"} · cubre ${fmtDay(period.period_start)} → ${fmtDay(period.period_end)}`,
    warning: lapsed ?? amountWarning(amount, sub.amount ?? null),
    blocked: false,
  };
}

/** Runs a confirmed proposal through the same functions the panel's buttons use. */
export async function runAssistantAction(p: ProposalPart): Promise<{ ok: boolean; message: string }> {
  if (p.action === "suspend") {
    const ok = await suspendClient(p.client_id);
    if (ok) window.dispatchEvent(new Event("coach-data-changed"));
    return ok ? { ok, message: `Acceso de ${p.client_name} pausado.` } : { ok, message: "No se pudo pausar el acceso." };
  }
  if (p.action === "reactivate") {
    const block = await reactivationBlock(p.client_id);
    if (block && !p.restart) {
      return { ok: false, message: `Tiene el pago vencido hace ${block.days} días: reiniciá su ciclo desde hoy o registrá su pago.` };
    }
    if (block && p.restart) {
      const start = toISODate(new Date());
      const saved = await upsertSubscription({ ...block.sub, start_date: start, due_override_date: null, due_override_reason: null });
      if (!saved) return { ok: false, message: "No se pudo reiniciar el ciclo." };
      await logSubscriptionChange(p.client_id, "start_date", block.sub.start_date, start, "Reinicio al reactivar desde la asistente");
    }
    const ok = await reactivateClient(p.client_id);
    if (ok) window.dispatchEvent(new Event("coach-data-changed"));
    if (!ok) return { ok, message: "No se pudo reactivar." };
    return { ok, message: block ? `${p.client_name} volvió a tener acceso y su ciclo arranca hoy.` : `${p.client_name} volvió a tener acceso.` };
  }
  const sub = await getSubscription(p.client_id);
  if (!sub) return { ok: false, message: "No tiene una asesoría cargada." };
  const period = computeNextPeriod(sub, await getPayments(p.client_id), 1);
  const r = await confirmPayment({
    client_id: p.client_id,
    payment_date: toISODate(new Date()),
    period_start: period.period_start,
    period_end: period.period_end,
    amount: p.amount ?? sub.amount ?? null,
    currency: sub.currency || "ARS",
    notes: "Registrado desde la asistente",
  });
  if (r.ok === false) {
    return {
      ok: false,
      message: r.error === "duplicate_period" ? "Ese período ya tiene un pago registrado." : "No se pudo registrar el pago.",
    };
  }
  await logSubscriptionChange(p.client_id, "payment_added", null, `${fmtDay(period.period_start)} → ${fmtDay(period.period_end)}`);
  const stillBlocked = !r.reactivated && (await reactivationBlock(p.client_id)) !== null;
  return {
    ok: true,
    message: `Pago registrado: cubre hasta el ${fmtDay(period.period_end)}${
      r.reactivated ? " y se reactivó su acceso" : stillBlocked ? ", pero sigue vencida y su acceso queda pausado" : ""
    }.`,
  };
}

const PROPOSAL_VERB: Record<AssistantAction, string> = {
  suspend: "pausar el acceso de",
  reactivate: "reactivar a",
  register_payment: "registrar el pago de",
};

/** Flattens the conversation for the model, including what happened with each proposal card. */
export function toModelMessages(messages: AssistantMessage[]) {
  return messages
    .map((m) => ({
      role: m.role,
      content: m.parts
        .map((p) => {
          if (p.type === "text") return p.text;
          if (p.type !== "proposal") return "";
          const state =
            p.status === "done" ? `confirmada y ejecutada (${p.result ?? ""})`
            : p.status === "failed" ? `confirmada pero falló (${p.result ?? ""})`
            : p.status === "cancelled" ? "cancelada por la entrenadora"
            : "todavía sin confirmar";
          return `[Tarjeta: ${PROPOSAL_VERB[p.action]} ${p.client_name} — ${state}]`;
        })
        .filter(Boolean)
        .join("\n")
        .slice(0, 6000),
    }))
    .filter((m) => m.content.trim().length > 0)
    .slice(-30);
}

export type AssistantEvent =
  | { type: "text"; delta: string }
  | { type: "tool"; id: string; name: string; state: "running" | "done" | "error"; input: unknown }
  | { type: "proposal"; id: string; action: AssistantAction; client_id: string; client_name: string; amount: number | null }
  | { type: "error"; message: string }
  | { type: "done" };

/** Sends the conversation and yields the assistant's events as they stream in. */
export async function* streamAssistant(
  messages: AssistantMessage[],
  brandName: string,
  signal: AbortSignal,
): AsyncGenerator<AssistantEvent> {
  const token = (await getSessionSafe())?.access_token;
  if (!token) throw new UserFacingError("Tu sesión se cerró. Volvé a entrar.");
  const snapshot = await buildCoachSnapshot(brandName);
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/coach-assistant`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ messages: toModelMessages(messages), snapshot }),
  });
  if (res.status === 401) throw new UserFacingError("Tu sesión se venció. Cerrá sesión y volvé a entrar.");
  if (!res.ok || !res.body) throw new UserFacingError("La asistente no pudo responder ahora. Probá de nuevo.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 2);
      if (line.startsWith("data:")) yield JSON.parse(line.slice(5)) as AssistantEvent;
    }
  }
}
