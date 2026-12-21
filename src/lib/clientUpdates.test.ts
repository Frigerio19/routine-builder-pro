import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { acceptClientUpdate, getClientUpdateAccepted } from "./clientUpdates";

describe("client update acceptance", () => {
  beforeEach(() => rpc.mockReset());
  it("shows the release until this client accepts it", async () => {
    rpc.mockResolvedValue({ data: { accepted: false }, error: null });
    expect(await getClientUpdateAccepted("client-link")).toBe(false);
    expect(rpc).toHaveBeenCalledWith("client_update_status_by_token", { _token: "client-link" });
  });
  it("does not show the same release after acceptance", async () => {
    rpc.mockResolvedValue({ data: { accepted: true }, error: null });
    expect(await getClientUpdateAccepted("client-link")).toBe(true);
  });
  it("saves acceptance with the client's own token", async () => {
    rpc.mockResolvedValue({ data: { accepted: true }, error: null });
    expect(await acceptClientUpdate("client-link")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("accept_client_update_by_token", { _token: "client-link" });
  });
  it("does not dismiss on a failed save", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "offline" } });
    await expect(acceptClientUpdate("client-link")).rejects.toThrow();
  });
  it("rejects invalid or revoked links", async () => {
    rpc.mockResolvedValue({ data: { error: "invalid_token" }, error: null });
    await expect(getClientUpdateAccepted("revoked-link")).rejects.toThrow();
  });
});