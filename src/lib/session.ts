import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** The browser's session lock was taken by another request; the session itself is fine. */
export function isSessionLockError(e: unknown): boolean {
  const err = e as { name?: string; message?: string } | null;
  return err?.name === "NavigatorLockAcquireTimeoutError" || /lock\b.*(stole|released|acquir)/i.test(err?.message ?? "");
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The signed-in session, read from the device without a network round trip.
 * A lock conflict between simultaneous requests is retried instead of surfacing.
 */
export async function getSessionSafe(retries = 3, delayMs = 250): Promise<Session | null> {
  for (let attempt = 0; ; attempt++) {
    try {
      const { data } = await supabase.auth.getSession();
      return data.session;
    } catch (e) {
      if (!isSessionLockError(e) || attempt >= retries) throw e;
      await wait(delayMs * (attempt + 1));
    }
  }
}

/** A message already written for the coach; anything else is an internal error. */
export class UserFacingError extends Error {}

/** What to show the coach when something fails: never a raw technical message. */
export function userFacingMessage(e: unknown, fallback: string): string {
  if (e instanceof UserFacingError && e.message) return e.message;
  if (isSessionLockError(e)) return "No se pudo comprobar tu sesión. Probá de nuevo en unos segundos.";
  if (e instanceof TypeError) return "No hay conexión con el servidor. Revisá tu internet y probá de nuevo.";
  return fallback;
}

const AUTH_MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, "Email o contraseña incorrectos."],
  [/email not confirmed/i, "Todavía no confirmaste tu email. Revisá tu correo."],
  [/already registered|already been registered/i, "Ese email ya tiene una cuenta."],
  [/rate limit|too many|security purposes/i, "Demasiados intentos. Esperá un minuto y probá de nuevo."],
  [/should be different/i, "La contraseña nueva tiene que ser distinta de la anterior."],
  [/password.*(at least|short|weak)|weak password/i, "La contraseña es muy corta o muy fácil. Elegí una más segura."],
  [/session.*(missing|expired|not found)/i, "El enlace venció. Pedí uno nuevo."],
  [/failed to fetch|load failed|network/i, "No hay conexión con el servidor. Revisá tu internet y probá de nuevo."],
];

/** Sign-in and password errors in the coach's language; never the provider's raw text. */
export function authErrorMessage(e: unknown, fallback = "No se pudo completar. Probá de nuevo."): string {
  if (isSessionLockError(e)) return userFacingMessage(e, fallback);
  const text = typeof e === "string" ? e : ((e as { message?: string } | null)?.message ?? "");
  return AUTH_MESSAGES.find(([re]) => re.test(text))?.[1] ?? fallback;
}
