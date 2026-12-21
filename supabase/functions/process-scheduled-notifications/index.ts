// Procesa la cola de notificaciones programadas y dispara reglas automáticas.
// Diseñada para ser invocada por cron (pg_cron + pg_net) cada 5 minutos.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function invokeSendPush(payload: any): Promise<any> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
    body: JSON.stringify(payload),
  });
  return await res.json().catch(() => ({}));
}

function buildTarget(targetType: string, userId: string, clientIds: string[]) {
  if (targetType === "all") return { type: "all_clients_of_coach", user_id: userId };
  if (targetType === "client" && clientIds.length === 1) return { type: "client", client_id: clientIds[0] };
  return { type: "clients", client_ids: clientIds };
}

// Diferencia en días entre next due y hoy (local del coach se aproxima a UTC para simpleza).
function diffDays(a: Date, b: Date): number {
  const ms = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime() -
             new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round(ms / 86400000);
}

function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d: Date, days: number): Date {
  const r = new Date(d); r.setDate(r.getDate() + days); return r;
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function applyTemplate(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => String(vars[k] ?? `{{${k}}}`));
}

async function processScheduled() {
  const nowIso = new Date().toISOString();
  const { data: pending } = await supabase
    .from("scheduled_notifications")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_at", nowIso)
    .limit(50);

  let processed = 0;
  for (const s of (pending || []) as any[]) {
    const target = buildTarget(s.target_type, s.user_id, s.target_client_ids || []);
    const result = await invokeSendPush({
      target,
      payload: { title: s.title, body: s.body, tag: `sched-${s.id}` },
      log_user_id: s.user_id,
      source: "scheduled",
      scheduled_id: s.id,
    });
    await supabase.from("scheduled_notifications").update({
      status: result?.ok ? "sent" : "failed",
      log_id: result?.log_id || null,
      error: result?.ok ? null : (result?.error || "send_failed"),
      updated_at: new Date().toISOString(),
    }).eq("id", s.id);
    processed++;
  }

  return processed;
}

/** "Ahora" en horario de Argentina (UTC-3), como fecha local sintética */
function nowInArgentina(): Date {
  const now = new Date();
  return new Date(now.getTime() - 3 * 60 * 60 * 1000);
}

async function processAutoRules() {
  const arNow = nowInArgentina();
  const nowH = arNow.getUTCHours();
  const today = new Date(arNow.getUTCFullYear(), arNow.getUTCMonth(), arNow.getUTCDate());
  const todayIso = isoDate(today);

  const { data: rules } = await supabase
    .from("auto_notification_rules")
    .select("*")
    .eq("enabled", true);

  let fired = 0;
  for (const rule of (rules || []) as any[]) {
    // Solo ejecutar dentro de la hora configurada (tolerancia 1h alrededor)
    if (Math.abs((rule.send_hour ?? 10) - nowH) > 1) continue;

    // Clientes activos del coach con suscripción
    const { data: subs } = await supabase
      .from("client_subscriptions")
      .select("client_id, start_date, cycle_days, cycle_mode")
      .eq("user_id", rule.user_id);
    if (!subs || subs.length === 0) continue;

    const clientIds = subs.map((s: any) => s.client_id);
    const { data: clients } = await supabase
      .from("clients").select("id, name, status")
      .in("id", clientIds).eq("status", "active");
    const activeMap = new Map((clients || []).map((c: any) => [c.id, c]));

    // último period_end por cliente
    const { data: payments } = await supabase
      .from("client_payments").select("client_id, period_end")
      .in("client_id", clientIds);
    const lastEndByClient = new Map<string, string>();
    for (const p of (payments || []) as any[]) {
      const prev = lastEndByClient.get(p.client_id);
      if (!prev || p.period_end > prev) lastEndByClient.set(p.client_id, p.period_end);
    }

    const matching: { id: string; name: string; daysUntil: number; nextDue: Date }[] = [];
    for (const s of subs as any[]) {
      const cli = activeMap.get(s.client_id);
      if (!cli) continue;
      const { data: due } = await supabase.rpc("_client_next_due", { _user_id: rule.user_id, _client_id: s.client_id });
      if (!due) continue;
      const nextDue = parseISO(due as string);
      const daysUntil = diffDays(nextDue, today);

      let match = false;
      if (rule.trigger_type === "days_before_due" && daysUntil === rule.days_offset) match = true;
      if (rule.trigger_type === "on_due_date" && daysUntil === 0) match = true;
      if (rule.trigger_type === "days_after_due" && daysUntil === -Math.abs(rule.days_offset)) match = true;
      if (match) matching.push({ id: s.client_id, name: cli.name, daysUntil, nextDue });
    }

    for (const m of matching) {
      // anti-duplicado
      const { data: ins, error: insErr } = await supabase
        .from("auto_notification_fires")
        .insert({ rule_id: rule.id, user_id: rule.user_id, client_id: m.id, fire_date: todayIso })
        .select("id").single();
      if (insErr) continue; // duplicado

      const vars = {
        nombre: m.name,
        dias: Math.abs(m.daysUntil),
        fecha: isoDate(m.nextDue),
      };
      const title = applyTemplate(rule.title, vars);
      const body = applyTemplate(rule.body, vars);

      const result = await invokeSendPush({
        target: { type: "client", client_id: m.id },
        payload: { title, body, tag: `auto-${rule.id}-${m.id}` },
        log_user_id: rule.user_id,
        source: "auto",
        rule_id: rule.id,
      });
      if (result?.log_id) {
        await supabase.from("auto_notification_fires").update({ log_id: result.log_id }).eq("id", (ins as any).id);
      }
      fired++;
    }

    await supabase.from("auto_notification_rules")
      .update({ last_run_at: new Date().toISOString() }).eq("id", rule.id);
  }
  return fired;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    // Auth guard: require service role key (used by pg_cron / internal callers)
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
    const cronSecret = Deno.env.get("CRON_SECRET");
    const headerSecret = req.headers.get("x-cron-secret");
    const isService = bearer && bearer === SERVICE_KEY;
    const isCron = cronSecret && headerSecret && headerSecret === cronSecret;
    if (!isService && !isCron) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const [scheduled, fired] = await Promise.all([processScheduled(), processAutoRules()]);
    return new Response(JSON.stringify({ ok: true, scheduled, fired }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("process error", e);
    return new Response(JSON.stringify({ error: e?.message || "unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
