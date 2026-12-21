import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY")!;
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") || "gpt-4o";
const MAX_STEPS = 5;

const ClientRow = z.object({
  id: z.string().uuid(),
  nombre: z.string().max(120),
  estado: z.string().max(40),
  plan: z.string().max(120).nullable(),
  precio: z.number().nullable(),
  vence: z.string().max(20).nullable(),
  dias_para_vencer: z.number().nullable(),
  rutina: z.string().max(160).nullable(),
});

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(6000) }))
    .min(1)
    .max(40),
  snapshot: z.object({
    hoy: z.string().max(40),
    marca: z.string().max(120),
    clientas: z.array(ClientRow).max(400),
  }),
});

const ACTIONS = ["suspend", "reactivate", "register_payment"] as const;

const tools = [
  {
    type: "function" as const,
    name: "get_client_detail",
    description:
      "Detalle de una alumna: asesoría, últimos pagos, entrenamientos terminados (duración y comentario), rutina actual y cargas recientes por ejercicio.",
    strict: true,
    parameters: {
      type: "object",
      properties: { client_id: { type: "string", description: "id de la alumna, tomado de la lista" } },
      required: ["client_id"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "get_recent_activity",
    description:
      "Actividad reciente de todo el estudio: entrenamientos terminados con su comentario y avisos (vencimientos, pagos, suspensiones) de los últimos días.",
    strict: true,
    parameters: {
      type: "object",
      properties: { days: { type: "integer", description: "cuántos días hacia atrás, de 1 a 30" } },
      required: ["days"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "propose_action",
    description:
      "Propone una acción sobre una alumna. NO la ejecuta: la entrenadora ve una tarjeta y la confirma ella. suspend = pausar el acceso; reactivate = devolver el acceso; register_payment = registrar el pago del próximo período.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: [...ACTIONS] },
        client_id: { type: "string", description: "id de la alumna, tomado de la lista" },
        amount: {
          type: ["number", "null"],
          description: "Solo para register_payment: monto si la entrenadora dijo uno; null para usar el precio de su plan.",
        },
      },
      required: ["action", "client_id", "amount"],
      additionalProperties: false,
    },
  },
];

const uuid = z.string().uuid();

async function clientDetail(db: SupabaseClient, clientId: string) {
  if (!uuid.safeParse(clientId).success) return { error: "id inválido" };
  const { data: client } = await db
    .from("clients")
    .select("id,name,email,phone,goal,notes,status,created_at")
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return { error: "No existe esa alumna" };
  const since = new Date(Date.now() - 45 * 86400000).toISOString();
  const [sub, payments, sessions, program, logs] = await Promise.all([
    db.from("client_subscriptions").select("plan_name,amount,currency,start_date,cycle_unit,cycle_count,due_override_date,auto_renew_pending").eq("client_id", clientId).maybeSingle(),
    db.from("client_payments").select("payment_date,period_start,period_end,amount,currency,method,notes").eq("client_id", clientId).order("period_end", { ascending: false }).limit(8),
    db.from("workout_sessions").select("day_name,completed_at,duration_seconds,feedback").eq("client_id", clientId).order("completed_at", { ascending: false }).limit(12),
    db.from("workout_programs").select("id,name,objective,version,updated_at").eq("client_id", clientId).eq("is_latest", true).maybeSingle(),
    db.from("exercise_set_logs").select("exercise_name,weight_kg,reps,logged_at").eq("client_id", clientId).gte("logged_at", since).order("logged_at", { ascending: false }).limit(400),
  ]);
  const byExercise = new Map<string, { ejercicio: string; mejor_peso_kg: number | null; series: number; ultima_vez: string }>();
  for (const l of logs.data ?? []) {
    const name = l.exercise_name ?? "Ejercicio";
    const row = byExercise.get(name) ?? { ejercicio: name, mejor_peso_kg: null, series: 0, ultima_vez: l.logged_at };
    row.series++;
    if (l.weight_kg !== null && (row.mejor_peso_kg === null || Number(l.weight_kg) > row.mejor_peso_kg)) row.mejor_peso_kg = Number(l.weight_kg);
    byExercise.set(name, row);
  }
  let days: string[] = [];
  if (program.data) {
    const { data: blocks } = await db.from("program_blocks").select("name").eq("program_id", program.data.id).order("order_index");
    days = (blocks ?? []).map((b) => b.name);
  }
  return {
    alumna: client,
    asesoria: sub.data ?? null,
    ultimos_pagos: payments.data ?? [],
    entrenamientos_terminados: (sessions.data ?? []).map((s) => ({
      dia: s.day_name,
      fecha: s.completed_at,
      minutos: s.duration_seconds ? Math.round(s.duration_seconds / 60) : null,
      comentario: s.feedback,
    })),
    rutina_actual: program.data ? { nombre: program.data.name, objetivo: program.data.objective, version: program.data.version, dias: days } : null,
    cargas_ultimos_45_dias: [...byExercise.values()].slice(0, 40),
  };
}

async function recentActivity(db: SupabaseClient, days: number) {
  const d = Math.min(30, Math.max(1, Math.round(days) || 7));
  const since = new Date(Date.now() - d * 86400000).toISOString();
  const [sessions, alerts, clients] = await Promise.all([
    db.from("workout_sessions").select("client_id,day_name,completed_at,duration_seconds,feedback").gte("completed_at", since).order("completed_at", { ascending: false }).limit(80),
    db.from("coach_alerts").select("client_id,kind,title,body,occurred_at,resolved_at").gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(80),
    db.from("clients").select("id,name"),
  ]);
  const names = new Map((clients.data ?? []).map((c) => [c.id, c.name]));
  return {
    dias: d,
    entrenamientos: (sessions.data ?? []).map((s) => ({
      alumna: names.get(s.client_id) ?? "—",
      dia: s.day_name,
      fecha: s.completed_at,
      minutos: s.duration_seconds ? Math.round(s.duration_seconds / 60) : null,
      comentario: s.feedback,
    })),
    avisos: (alerts.data ?? []).map((a) => ({
      alumna: a.client_id ? names.get(a.client_id) ?? "—" : null,
      tipo: a.kind,
      titulo: a.title,
      detalle: a.body,
      fecha: a.occurred_at,
      resuelto: !!a.resolved_at,
    })),
  };
}

function instructions(s: z.infer<typeof Body>["snapshot"]) {
  return [
    `Sos la asistente de ${s.marca}, un estudio de entrenamiento online. Hablás con la entrenadora (la dueña) dentro de su panel.`,
    `Hoy es ${s.hoy} (hora de Argentina). Respondé siempre en español rioplatense, corto y directo. Montos en pesos argentinos con punto de miles.`,
    "Usá solo los datos de abajo y los que traigan las herramientas. Si un dato no está, decilo; no inventes.",
    "Estados: «al día», «por vencer» (faltan pocos días), «vencida» (pasó la fecha, hasta 3 días de gracia), «suspendida» (acceso pausado), «sin asesoría» (sin plan cargado), «inactiva».",
    "Para cambiar algo (pausar, reactivar o registrar un pago) llamá a propose_action. Eso solo muestra una tarjeta: nada cambia hasta que ella toca Confirmar. Nunca digas que ya lo hiciste; decí que confirme en la tarjeta.",
    "«plan» es solo el nombre del plan y puede venir vacío: si el estado no es «sin asesoría», la alumna tiene asesoría cargada.",
    "Una alumna suspendida con dias_para_vencer de -3 o menos no puede quedar activa sin pago: se vuelve a pausar sola. Si piden reactivarla, proponé reactivate igual: la tarjeta le deja reiniciar el ciclo desde hoy o registrar el pago; avisáselo en una línea. Si dice que ya pagó, proponé register_payment.",
    "La rutina no se activa aparte: cuando la alumna tiene acceso ve sola su última rutina.",
    "Si el nombre coincide con más de una alumna o con ninguna, preguntá cuál antes de proponer. No propongas acciones que ella no pidió.",
    "No podés armar ni editar rutinas, borrar alumnas ni cambiar precios: si te lo pide, decile dónde hacerlo en el panel.",
    "No muestres ids. Usá listas cortas cuando enumeres alumnas.",
    "",
    "ALUMNAS (JSON):",
    JSON.stringify(s.clientas),
  ].join("\n");
}

function sse(data: unknown) {
  return new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`);
}

function friendlyError(e: unknown): string {
  if (e instanceof Error && e.message.includes("429")) return "Hay muchas consultas juntas. Probá de nuevo en un momento.";
  if (e instanceof Error && e.message.includes("402")) return "Se terminó el saldo para usar la asistente. Hay que sumar créditos para seguir.";
  return "Algo falló al responder. Probá de nuevo.";
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!bearer) return json({ error: "unauthorized" }, 401);
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${bearer}` } } });
  const { data: auth, error: authErr } = await db.auth.getUser(bearer);
  if (authErr || !auth?.user) return json({ error: "unauthorized" }, 401);

  let raw: unknown;
  try { raw = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { messages, snapshot } = parsed.data;

  type ChatMessage = { role: string; content?: string | null; tool_calls?: unknown[]; tool_call_id?: string; name?: string };
  const chatMessages: ChatMessage[] = [
    { role: "system", content: instructions(snapshot) },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  const openaiTools = tools.map((t) => ({
    type: "function" as const,
    function: { name: t.name, description: t.description, strict: t.strict, parameters: t.parameters },
  }));

  async function chatStream(msgs: ChatMessage[]): Promise<Response> {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: JSON.stringify({ model: OPENAI_MODEL, messages: msgs, tools: openaiTools, stream: true }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
    return res;
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (d: unknown) => controller.enqueue(sse(d));
      try {
        for (let step = 0; step < MAX_STEPS; step++) {
          const res = await chatStream(chatMessages);
          const reader = res.body!.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          let assistantContent = "";
          const toolCalls = new Map<number, { id: string; name: string; arguments: string }>();

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop()!;
            for (const line of lines) {
              if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
              let chunk: { choices?: { delta?: { content?: string; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] }; finish_reason?: string }[] };
              try { chunk = JSON.parse(line.slice(6)); } catch { continue; }
              const delta = chunk.choices?.[0]?.delta;
              if (!delta) continue;
              if (delta.content) { send({ type: "text", delta: delta.content }); assistantContent += delta.content; }
              if (delta.tool_calls) {
                for (const tc of delta.tool_calls) {
                  const existing = toolCalls.get(tc.index) ?? { id: "", name: "", arguments: "" };
                  if (tc.id) existing.id = tc.id;
                  if (tc.function?.name) existing.name = tc.function.name;
                  if (tc.function?.arguments) existing.arguments += tc.function.arguments;
                  toolCalls.set(tc.index, existing);
                }
              }
            }
          }

          if (toolCalls.size === 0) break;

          const assistantMsg: ChatMessage = { role: "assistant", content: assistantContent || null, tool_calls: [...toolCalls.values()].map((tc) => ({ id: tc.id, type: "function", function: { name: tc.name, arguments: tc.arguments } })) };
          chatMessages.push(assistantMsg);

          for (const [, call] of toolCalls) {
            let args: Record<string, unknown> = {};
            try { args = JSON.parse(call.arguments || "{}"); } catch { /* handled below */ }
            send({ type: "tool", id: call.id, name: call.name, state: "running", input: args });
            let output: unknown;
            try {
              if (call.name === "get_client_detail") output = await clientDetail(db, String(args.client_id ?? ""));
              else if (call.name === "get_recent_activity") output = await recentActivity(db, Number(args.days ?? 7));
              else if (call.name === "propose_action") {
                const action = z.enum(ACTIONS).safeParse(args.action);
                const id = uuid.safeParse(args.client_id);
                const { data: c } = id.success
                  ? await db.from("clients").select("id,name,status").eq("id", id.data).maybeSingle()
                  : { data: null };
                if (!action.success || !c) output = { error: "No se pudo armar la propuesta: alumna o acción inválida." };
                else {
                  const amount = typeof args.amount === "number" && args.amount > 0 ? args.amount : null;
                  send({ type: "proposal", id: call.id, action: action.data, client_id: c.id, client_name: c.name, amount });
                  output = { mostrado: true, ejecutado: false, nota: "La tarjeta ya está en pantalla. Pedile que la confirme." };
                }
              } else output = { error: "herramienta desconocida" };
            } catch (e) {
              console.error("tool failed", call.name, e);
              output = { error: "No se pudieron leer los datos." };
            }
            const failed = !!(output && typeof output === "object" && "error" in (output as object));
            send({ type: "tool", id: call.id, name: call.name, state: failed ? "error" : "done", input: args });
            chatMessages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output) });
          }
        }
        send({ type: "done" });
      } catch (e) {
        console.error("coach-assistant failed", e);
        send({ type: "error", message: friendlyError(e) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
});
