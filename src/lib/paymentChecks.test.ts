import { describe, it, expect } from "vitest";
import { findOverlaps, amountWarning, type ClientPayment } from "./subscriptions";

const p = (id: string, s: string, e: string): ClientPayment => ({
  id, client_id: "c", payment_date: s, period_start: s, period_end: e, amount: 50000, currency: "ARS",
  notes: null, created_at: s, cycles_covered: 1, method: "transfer", manual_period: false,
});

describe("payment checks", () => {
  it("detects overlapping periods", () => {
    expect(findOverlaps([p("a", "2026-08-30", "2026-11-27"), p("b", "2026-10-13", "2026-11-12")]).length).toBe(1);
  });
  it("contiguous periods do not overlap", () => {
    expect(findOverlaps([p("a", "2026-08-28", "2026-11-27"), p("b", "2026-11-28", "2026-12-27")]).length).toBe(0);
  });
  it("warns when 50 is entered instead of 50.000", () => {
    expect(amountWarning(50, 50000)).not.toBeNull();
  });
  it("accepts 150.000 for 3 cycles of 50.000", () => {
    expect(amountWarning(150000, 50000, 3)).toBeNull();
  });
});
