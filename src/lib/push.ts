// Web Push helpers (client-side)
import { supabase } from "@/integrations/supabase/client";

export const VAPID_PUBLIC_KEY =
  "BDFPB_rFWjgaR-ApGiEtGmuAV9Sgp18ToDTSHXQ2YnMIt6v8OqgYym3lp6HXsHiPBr-fphy-gAg4QEtLfMiCoZ0";

export function isPushSupported(): boolean {
  return typeof window !== "undefined"
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function arrayBufferToBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function getSWReg(): Promise<ServiceWorkerRegistration | null> {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ?? null;
  } catch {
    return null;
  }
}

export type PushStatus = "unsupported" | "denied" | "granted" | "default";

export function currentPermissionStatus(): PushStatus {
  if (!isPushSupported()) return "unsupported";
  const p = Notification.permission;
  if (p === "granted") return "granted";
  if (p === "denied") return "denied";
  return "default";
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await getSWReg();
  if (!reg) return null;
  return await reg.pushManager.getSubscription();
}

async function ensureSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await getSWReg();
  if (!reg) return null;
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
  });
}

function subscriptionToKeys(sub: PushSubscription) {
  const json = sub.toJSON() as any;
  return {
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh ?? arrayBufferToBase64(sub.getKey?.("p256dh") ?? null),
    auth: json.keys?.auth ?? arrayBufferToBase64(sub.getKey?.("auth") ?? null),
  };
}

// ─── Client (portal token) ───
export async function enableClientPush(token: string): Promise<{ ok: boolean; reason?: string }> {
  if (!isPushSupported()) return { ok: false, reason: "unsupported" };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, reason: perm };
  const sub = await ensureSubscription();
  if (!sub) return { ok: false, reason: "subscribe_failed" };
  const { endpoint, p256dh, auth } = subscriptionToKeys(sub);
  const { error } = await supabase.rpc("register_push_by_token" as any, {
    _token: token, _endpoint: endpoint, _p256dh: p256dh, _auth: auth,
    _user_agent: navigator.userAgent.slice(0, 200),
  });
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

export async function disableClientPush(token: string): Promise<void> {
  const sub = await getExistingSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await supabase.rpc("unregister_push_by_token" as any, { _token: token, _endpoint: endpoint });
  try { await sub.unsubscribe(); } catch {}
}

// ─── Coach (authenticated) ───
export async function enableCoachPush(): Promise<{ ok: boolean; reason?: string }> {
  if (!isPushSupported()) return { ok: false, reason: "unsupported" };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, reason: perm };
  const sub = await ensureSubscription();
  if (!sub) return { ok: false, reason: "subscribe_failed" };
  const { endpoint, p256dh, auth } = subscriptionToKeys(sub);
  const { error } = await supabase.rpc("register_push_for_coach" as any, {
    _endpoint: endpoint, _p256dh: p256dh, _auth: auth,
    _user_agent: navigator.userAgent.slice(0, 200),
  });
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

export async function disableCoachPush(): Promise<void> {
  const sub = await getExistingSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await supabase.rpc("unregister_push_for_coach" as any, { _endpoint: endpoint });
  try { await sub.unsubscribe(); } catch {}
}

// ─── Send (calls edge function) ───
export async function sendPushToClient(clientId: string, title: string, body: string, url?: string) {
  try {
    await supabase.functions.invoke("send-push", {
      body: { target: { type: "client", client_id: clientId }, payload: { title, body, url, tag: `client-${clientId}` } },
    });
  } catch (e) { console.warn("sendPushToClient failed", e); }
}

export async function sendPushToCoach(userId: string, title: string, body: string, url?: string) {
  try {
    await supabase.functions.invoke("send-push", {
      body: { target: { type: "coach", user_id: userId }, payload: { title, body, url, tag: `coach-${userId}` } },
    });
  } catch (e) { console.warn("sendPushToCoach failed", e); }
}

export async function sendPushToCoachOfClient(clientId: string, title: string, body: string, url?: string) {
  try {
    await supabase.functions.invoke("send-push", {
      body: { target: { type: "coach_of_client", client_id: clientId }, payload: { title, body, url, tag: `coach-of-${clientId}` } },
    });
  } catch (e) { console.warn("sendPushToCoachOfClient failed", e); }
}

export async function sendPushToAllClients(coachUserId: string, title: string, body: string, url?: string) {
  return await supabase.functions.invoke("send-push", {
    body: { target: { type: "all_clients_of_coach", user_id: coachUserId }, payload: { title, body, url, tag: `broadcast-${Date.now()}` } },
  });
}

export async function sendPushToClientCustom(clientId: string, title: string, body: string, url?: string) {
  return await supabase.functions.invoke("send-push", {
    body: { target: { type: "client", client_id: clientId }, payload: { title, body, url, tag: `custom-${clientId}-${Date.now()}` } },
  });
}
