import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("./store", () => ({ getCurrentUserId: async () => "u" }));
import { computeStatus, computeNextPeriod, paymentCoverageCycle, reactivationBlockedDays, toISODate, type ClientSubscription, type ClientPayment } from "./subscriptions";

const sub = (start: string, extra: Partial<ClientSubscription> = {}): ClientSubscription => ({
  id: "s", client_id: "c", start_date: start, cycle_days: 30, amount: null, currency: "ARS", notes: null,
  cycle_mode: "days", billing_day: null, cycle_unit: "month", cycle_count: 1,
  due_override_date: null, due_override_reason: null, ...extra,
});
const pay = (s: ClientSubscription, prev: ClientPayment[], date: string, cycles = 1): ClientPayment => {
  const p = computeNextPeriod(s, prev, cycles);
  return { id: date + prev.length, client_id: "c", payment_date: date, period_start: p.period_start, period_end: p.period_end,
    amount: null, currency: "ARS", notes: null, created_at: date, cycles_covered: cycles, method: "transfer", manual_period: false };
};
const due = (s: ClientSubscription, p: ClientPayment[], today = new Date(2026, 9, 20)) => {
  const date = computeStatus(s, p, today).nextDueDate;
  if (!date) throw new Error("Missing due date");
  return toISODate(date);
};

describe("vencimiento anclado a la fecha de inicio", () => {
  it("1. inicio 13 oct sin pagos → vence 13 nov", () => {
    expect(due(sub("2026-10-13"), [])).toBe("2026-11-13");
  });
  it("2. paga el 20 oct → cubre 13 oct–12 nov, vence 13 nov", () => {
    const s = sub("2026-10-13");
    const p = pay(s, [], "2026-10-20");
    expect([p.period_start, p.period_end]).toEqual(["2026-10-13", "2026-11-12"]);
    expect(due(s, [p])).toBe("2026-11-13");
  });
  it("3. inicio 31 ene → 28 feb → 31 mar", () => {
    const s = sub("2027-01-31");
    const p1 = pay(s, [], "2027-01-31");
    expect(due(s, [p1])).toBe("2027-02-28");
    const p2 = pay(s, [p1], "2027-02-28");
    expect(due(s, [p1, p2])).toBe("2027-03-31");
  });
  it("4. paga 3 meses juntos → avanza 3 ciclos", () => {
    const s = sub("2026-10-13");
    expect(due(s, [pay(s, [], "2026-10-13", 3)])).toBe("2027-01-13");
  });
  it("5. pago 5 días tarde → al día y sigue anclado", () => {
    const s = sub("2026-09-10");
    const p1 = pay(s, [], "2026-09-10");
    expect(computeStatus(s, [p1], new Date(2026, 9, 15)).status).toBe("overdue");
    const p2 = pay(s, [p1], "2026-10-15");
    expect(due(s, [p1, p2], new Date(2026, 9, 15))).toBe("2026-11-10");
    expect(computeStatus(s, [p1, p2], new Date(2026, 9, 15)).status).toBe("active");
  });
  it("6. cambiar la fecha de inicio no reescribe cobertura pagada", () => {
    const s = sub("2026-10-13");
    const p = pay(s, [], "2026-10-13");
    expect(due({ ...s, start_date: "2026-10-05" }, [p])).toBe("2026-11-13");
  });
  it("7. ajuste manual manda y queda marcado", () => {
    const st = computeStatus(sub("2026-10-13", { due_override_date: "2026-11-20" }), []);
    expect(st.nextDueDate && toISODate(st.nextDueDate)).toBe("2026-11-20");
    expect(st.manualOverride).toBe(true);
  });
});

describe("plan changes preserve purchased coverage", () => {
  it("three monthly payments remain three months when switched to quarterly", () => {
    const monthly = sub("2026-07-28");
    const payments: ClientPayment[] = [];
    for (const date of ["2026-07-28", "2026-08-28", "2026-09-28"]) payments.push(pay(monthly, payments, date));
    const original = JSON.stringify(payments);
    const quarterly = { ...monthly, cycle_count: 3, amount: 120000 };
    expect(due(quarterly, payments)).toBe("2026-10-28");
    expect(computeStatus(quarterly, payments, new Date(2026, 9, 30)).status).toBe("overdue");
    expect(computeNextPeriod(quarterly, payments)).toEqual({ period_start: "2026-10-28", period_end: "2027-01-27", next_due: "2027-01-28" });
    expect(JSON.stringify(payments)).toBe(original);
    expect(paymentCoverageCycle(payments[0])).toEqual({ cycle_unit: "month", cycle_count: 1 });
  });
  it("switching quarterly to monthly retains the paid quarter", () => {
    const quarterly = sub("2026-07-28", { cycle_count: 3 });
    const payments = [pay(quarterly, [], "2026-07-28")];
    const monthly = { ...quarterly, cycle_count: 1 };
    expect(due(monthly, payments)).toBe("2026-10-28");
    expect(computeNextPeriod(monthly, payments).period_end).toBe("2026-11-27");
    expect(paymentCoverageCycle(payments[0]).cycle_count).toBe(3);
  });
  it("uses farthest stored coverage regardless of load order or manual flag", () => {
    const s = sub("2026-07-28");
    const p1 = pay(s, [], "2026-10-01");
    const p2 = { ...pay(s, [p1], "2026-07-29"), manual_period: true, period_end: "2026-11-27" };
    expect(due(s, [p2, p1])).toBe("2026-11-28");
    expect(computeNextPeriod(s, [p1, p2]).period_start).toBe("2026-11-28");
  });
  it("editing an amount and deleting an earlier payment do not reinterpret remaining coverage", () => {
    const s = sub("2026-07-28");
    const first = pay(s, [], "2026-07-28");
    const second = pay(s, [first], "2026-08-28");
    expect(due({ ...s, cycle_count: 3 }, [{ ...second, amount: 50000 }])).toBe("2026-09-28");
    expect(due(s, [first])).toBe("2026-08-28");
  });
  it("ignores historical payments ending before a restarted advisory", () => {
    const s = sub("2026-10-13");
    const p = { ...pay(s, [], "2026-07-01"), period_start: "2026-07-01", period_end: "2026-07-31" };
    expect(due(s, [p])).toBe("2026-11-13");
    expect(computeNextPeriod(s, [p]).period_start).toBe("2026-10-13");
  });
});

describe("reactivar sin pago", () => {
  it("vencida hace 3 días o más: no se sostiene, hay que registrar el pago", () => {
    expect(reactivationBlockedDays({ daysUntilDue: -3 })).toBe(3);
    expect(reactivationBlockedDays({ daysUntilDue: -177 })).toBe(177);
  });
  it("dentro de los días de gracia, al día o sin asesoría: se puede reactivar", () => {
    expect(reactivationBlockedDays({ daysUntilDue: -2 })).toBeNull();
    expect(reactivationBlockedDays({ daysUntilDue: 10 })).toBeNull();
    expect(reactivationBlockedDays({ daysUntilDue: null })).toBeNull();
  });
});
