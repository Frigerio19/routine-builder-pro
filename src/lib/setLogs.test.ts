import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { isPersonalRecord, isSetComplete } from "./setLogs";

describe("isPersonalRecord", () => {
  it("is a record when the weight beats the earlier best", () => {
    expect(isPersonalRecord(45, { weight_kg: 42.5 })).toBe(true);
  });

  it("is not a record when the weight only matches or stays below the best", () => {
    expect(isPersonalRecord(42.5, { weight_kg: 42.5 })).toBe(false);
    expect(isPersonalRecord(40, { weight_kg: 42.5 })).toBe(false);
  });

  it("is not a record the first time an exercise is logged", () => {
    expect(isPersonalRecord(45, undefined)).toBe(false);
    expect(isPersonalRecord(45, { weight_kg: null })).toBe(false);
  });

  it("is not a record without a weight", () => {
    expect(isPersonalRecord(null, { weight_kg: 40 })).toBe(false);
  });
});

describe("isSetComplete", () => {
  it("is complete with only repetitions, for exercises without load", () => {
    expect(isSetComplete({ reps: 12 })).toBe(true);
  });

  it("is not complete with a weight but no repetitions", () => {
    expect(isSetComplete({ reps: null })).toBe(false);
    expect(isSetComplete(undefined)).toBe(false);
  });
});
