// Send Web Push notifications.
// Body: { target, payload, log_user_id?, source?, rule_id?, scheduled_id? }
// target:
//   { type: "coach", user_id }
//   { type: "client", client_id }
//   { type: "clients", client_ids: string[] }
//   { type: "all_clients_of_coach", user_id }
//   { type: "coach_of_client", client_id }
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@julivigano.app";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // ─── Authentication guard ───
    // Accept either:
    //  - Service role key (internal callers: pg_cron, process-scheduled-notifications)
    //  - Authenticated coach JWT (must own the targeted user_id / log_user_id)
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!bearer) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let isInternal = false;
    let authUserId: string | null = null;
    if (bearer === SERVICE_KEY) {
      isInternal = true;
    } else {
      const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
      });
      const { data: { user }, error: authErr } = await userClient.auth.getUser(bearer);
      if (authErr || !user) {
        return new Response(JSON.stringify({ error: "unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      authUserId = user.id;
    }

    const { target, payload, log_user_id, source, rule_id, scheduled_id } = await req.json();
    if (!target?.type || !payload?.title) {
      return new Response(JSON.stringify({ error: "invalid_body" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // For coach-authenticated callers: lock targets and log_user_id to their own user_id
    if (!isInternal) {
      const uid = authUserId!;
      if (log_user_id && log_user_id !== uid) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if ((target.type === "coach" || target.type === "all_clients_of_coach") && target.user_id !== uid) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Verify ownership for client/clients/coach_of_client targets
      const clientIdsToCheck: string[] = [];
      if (target.type === "client" && target.client_id) clientIdsToCheck.push(target.client_id);
      else if (target.type === "clients" && Array.isArray(target.client_ids)) clientIdsToCheck.push(...target.client_ids);
      else if (target.type === "coach_of_client" && target.client_id) clientIdsToCheck.push(target.client_id);
      if (clientIdsToCheck.length > 0) {
        const { data: owned } = await supabase.from("clients")
          .select("id").eq("user_id", uid).in("id", clientIdsToCheck);
        const ownedSet = new Set((owned || []).map((c: any) => c.id));
        if (clientIdsToCheck.some((id) => !ownedSet.has(id))) {
          return new Response(JSON.stringify({ error: "forbidden" }), {
            status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // Resolve list of client_ids this notification targets (for per-recipient logging)
    let targetClientIds: string[] = [];
    let targetType: string = target.type;

    if (target.type === "client" && target.client_id) {
      targetClientIds = [target.client_id];
    } else if (target.type === "clients" && Array.isArray(target.client_ids)) {
      targetClientIds = target.client_ids.filter((x: any) => typeof x === "string");
    } else if (target.type === "all_clients_of_coach" && target.user_id) {
      const { data: cs } = await supabase
        .from("clients").select("id")
        .eq("user_id", target.user_id).eq("status", "active");
      targetClientIds = (cs || []).map((c: any) => c.id);
    }

    // Build subscription query
    let subsQuery = supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth, client_id, user_id");

    if (target.type === "coach" && target.user_id) {
      subsQuery = subsQuery.eq("user_id", target.user_id);
    } else if (target.type === "coach_of_client" && target.client_id) {
      const { data: cli } = await supabase.from("clients").select("user_id").eq("id", target.client_id).maybeSingle();
      if (!cli?.user_id) {
        return new Response(JSON.stringify({ error: "client_not_found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      subsQuery = subsQuery.eq("user_id", cli.user_id);
    } else if (targetClientIds.length > 0) {
      subsQuery = subsQuery.in("client_id", targetClientIds);
    } else if (target.type !== "coach") {
      // empty target list → nothing to do but still log
      const empty = await maybeLog({
        log_user_id, title: payload.title, body: payload.body || "",
        targetType, targetClientIds, total: 0, delivered: 0, failed: 0, removed: 0,
        recipients: [], source, rule_id, scheduled_id,
      });
      return new Response(JSON.stringify({ ok: true, sent: 0, removed: 0, total: 0, log_id: empty }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: subs, error } = await subsQuery;
    if (error) throw error;

    // Pre-fetch client names (used both for {{nombre}} rendering and recipients breakdown)
    const nameMap = new Map<string, string>();
    const allCids = Array.from(new Set([
      ...targetClientIds,
      ...((subs || []).map((s: any) => s.client_id).filter(Boolean) as string[]),
    ]));
    if (allCids.length > 0) {
      const { data: names } = await supabase.from("clients")
        .select("id, name").in("id", allCids);
      for (const n of (names || []) as any[]) nameMap.set(n.id, n.name);
    }

    const applyTpl = (text: string, vars: Record<string, string | number>) =>
      text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => String(vars[k] ?? `{{${k}}}`));

    const buildPayload = (cid: string | null) => {
      const nombre = (cid && nameMap.get(cid)) || "";
      return JSON.stringify({
        title: applyTpl(payload.title, { nombre }),
        body: applyTpl(payload.body || "", { nombre }),
        url: payload.url || "/",
        tag: payload.tag || "default",
      });
    };

    // Per-client tracking
    const byClient = new Map<string, { delivered: number; failed: number; devices: number }>();
    for (const cid of targetClientIds) byClient.set(cid, { delivered: 0, failed: 0, devices: 0 });

    let sent = 0, removed = 0, failed = 0;
    await Promise.all((subs || []).map(async (s: any) => {
      const cid = s.client_id as string | null;
      if (cid && byClient.has(cid)) byClient.get(cid)!.devices += 1;
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          buildPayload(cid),
        );
        sent++;
        if (cid && byClient.has(cid)) byClient.get(cid)!.delivered += 1;
      } catch (err: any) {
        const code = err?.statusCode;
        if (code === 404 || code === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", s.id);
          removed++;
        } else {
          failed++;
          console.error("push error", s.endpoint, code, err?.body);
        }
        if (cid && byClient.has(cid)) byClient.get(cid)!.failed += 1;
      }
    }));

    // Build recipients breakdown enriched with names
    let recipients: any[] = [];
    if (targetClientIds.length > 0) {
      recipients = targetClientIds.map((cid) => {
        const r = byClient.get(cid) || { delivered: 0, failed: 0, devices: 0 };
        return {
          client_id: cid,
          client_name: nameMap.get(cid) || "—",
          devices: r.devices,
          delivered: r.delivered,
          failed: r.failed,
          status: r.devices === 0 ? "no_device" : r.delivered > 0 ? "delivered" : "failed",
        };
      });
    }

    const log_id = await maybeLog({
      log_user_id, title: payload.title, body: payload.body || "",
      targetType, targetClientIds, total: subs?.length ?? 0,
      delivered: sent, failed, removed, recipients,
      source, rule_id, scheduled_id,
    });

    return new Response(JSON.stringify({ ok: true, sent, removed, failed, total: subs?.length ?? 0, recipients, log_id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("send-push error", e);
    return new Response(JSON.stringify({ error: e?.message ?? "unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function maybeLog(opts: {
  log_user_id?: string;
  title: string;
  body: string;
  targetType: string;
  targetClientIds: string[];
  total: number;
  delivered: number;
  failed: number;
  removed: number;
  recipients: any[];
  source?: string;
  rule_id?: string;
  scheduled_id?: string;
}): Promise<string | null> {
  if (!opts.log_user_id) return null;
  const { data, error } = await supabase.from("notification_logs").insert({
    user_id: opts.log_user_id,
    title: opts.title,
    body: opts.body,
    target_type: opts.targetType,
    target_client_ids: opts.targetClientIds,
    total_subs: opts.total,
    delivered: opts.delivered,
    failed: opts.failed,
    removed: opts.removed,
    recipients: opts.recipients,
    status: "sent",
    source: opts.source || "manual",
    rule_id: opts.rule_id || null,
    scheduled_id: opts.scheduled_id || null,
  }).select("id").single();
  if (error) { console.error("log insert error", error); return null; }
  return (data as any)?.id ?? null;
}
