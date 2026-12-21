import { describe, expect, it } from "vitest";
import { diffRows, signatureMap } from "./routineDiff";
import { shouldRefreshOnReturn } from "@/hooks/useCoachRefresh";

const cols = ["block_id", "sets", "reps", "order_index"];
const row = (id: string, reps = "10", order_index = 0, block_id = "b1") => ({ id, block_id, sets: "3", reps, order_index });

describe("saving a routine writes only what changed", () => {
  it("writes nothing when the routine is identical to what is stored", () => {
    const rows = [row("a"), row("b", "12", 1)];
    const d = diffRows(signatureMap(rows, cols), rows, cols);
    expect(d.upsert).toEqual([]);
    expect(d.removeIds).toEqual([]);
  });

  it("writes only the exercise whose data changed", () => {
    const saved = signatureMap([row("a"), row("b", "12", 1), row("c", "8", 2)], cols);
    const d = diffRows(saved, [row("a"), row("b", "15", 1), row("c", "8", 2)], cols);
    expect(d.upsert.map((r) => r.id)).toEqual(["b"]);
    expect(d.removeIds).toEqual([]);
  });

  it("writes new exercises, removes deleted ones and rewrites moved ones", () => {
    const saved = signatureMap([row("a"), row("b", "12", 1), row("c", "8", 2)], cols);
    const d = diffRows(saved, [row("c", "8", 0, "b2"), row("a", "10", 1), row("n", "20", 2)], cols);
    expect(d.upsert.map((r) => r.id).sort()).toEqual(["a", "c", "n"]);
    expect(d.removeIds).toEqual(["b"]);
  });

  it("treats an empty optional value and a missing one as the same", () => {
    const saved = signatureMap([{ id: "a", block_id: "b1", sets: "3", reps: null, order_index: 0 }], cols);
    const d = diffRows(saved, [{ id: "a", block_id: "b1", sets: "3", order_index: 0 }], cols);
    expect(d.upsert).toEqual([]);
  });
});

describe("coach screens reload when she comes back to the tab", () => {
  it("does not reload data loaded less than a minute ago", () => {
    expect(shouldRefreshOnReturn(1_000_000, 1_000_000 + 59_000)).toBe(false);
  });
  it("reloads data that is a minute old or more", () => {
    expect(shouldRefreshOnReturn(1_000_000, 1_000_000 + 60_000)).toBe(true);
  });
});
