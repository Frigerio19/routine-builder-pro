import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ calls: 0, impl: async (): Promise<unknown> => ({ data: { session: null } }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: () => { auth.calls++; return auth.impl(); } } },
}));

import { authErrorMessage, getSessionSafe, isSessionLockError, UserFacingError, userFacingMessage } from "./session";

const lockError = () =>
  Object.assign(new Error('Lock "lock:sb-x-auth-token" was released because another request stole it'), {
    name: "NavigatorLockAcquireTimeoutError",
  });

describe("session lock conflicts", () => {
  beforeEach(() => { auth.calls = 0; });

  it("retries a stolen lock and returns the session", async () => {
    const session = { access_token: "t", user: { id: "u1" } };
    auth.impl = async () => {
      if (auth.calls < 3) throw lockError();
      return { data: { session } };
    };
    await expect(getSessionSafe(3, 0)).resolves.toBe(session);
    expect(auth.calls).toBe(3);
  });

  it("gives up after the retries", async () => {
    auth.impl = async () => { throw lockError(); };
    const err = await getSessionSafe(2, 0).catch((e) => e);
    expect(String(err)).toMatch(/stole/);
    expect(auth.calls).toBe(3);
  });

  it("does not retry other errors", async () => {
    auth.impl = async () => { throw new Error("boom"); };
    const err = await getSessionSafe(3, 0).catch((e) => e);
    expect(String(err)).toMatch(/boom/);
    expect(auth.calls).toBe(1);
  });

  it("translates sign-in errors and hides unknown ones", () => {
    expect(authErrorMessage({ message: "Invalid login credentials" })).toBe("Email o contraseña incorrectos.");
    expect(authErrorMessage({ message: "unexpected_failure xyz" }, "No se pudo iniciar sesión.")).toBe("No se pudo iniciar sesión.");
  });

  it("never shows an internal message to the coach", () => {
    const fallback = "La asistente no pudo responder ahora. Probá de nuevo.";
    expect(isSessionLockError(lockError())).toBe(true);
    expect(userFacingMessage(lockError(), fallback)).not.toMatch(/lock|stole/i);
    expect(userFacingMessage(new Error("relation does not exist"), fallback)).toBe(fallback);
    expect(userFacingMessage(new UserFacingError("Tu sesión se cerró. Volvé a entrar."), fallback)).toBe("Tu sesión se cerró. Volvé a entrar.");
  });
});
