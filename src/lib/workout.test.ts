import { describe, expect, it } from "vitest";
import { buildWorkoutSteps, elapsedSeconds, formatClock, formatDuration } from "./workout";

const ex = (id: string, superset?: string) => ({ id, item_type: "exercise" as const, superset_group_id: superset });
const note = (id: string) => ({ id, item_type: "text" as const });

describe("buildWorkoutSteps", () => {
  it("goes exercise by exercise in routine order across blocks", () => {
    const steps = buildWorkoutSteps([
      { id: "b1", name: "Activación", items: [ex("a"), ex("b")] },
      { id: "b2", name: "Fuerza", items: [ex("c")] },
    ]);
    expect(steps.map((s) => s.items.map((i) => i.id))).toEqual([["a"], ["b"], ["c"]]);
    expect(steps[2].blockName).toBe("Fuerza");
  });

  it("keeps a superset together as one step even when its exercises are not next to each other", () => {
    const steps = buildWorkoutSteps([
      { id: "b1", name: "Fuerza", items: [ex("prensa", "g1"), ex("otro"), ex("goblet", "g1")] },
    ]);
    expect(steps.map((s) => s.items.map((i) => i.id))).toEqual([["prensa", "goblet"], ["otro"]]);
    expect(steps[0].isSuperset).toBe(true);
    expect(steps[1].isSuperset).toBe(false);
  });

  it("shows a coach note with the exercise that follows it, or with the last one", () => {
    const steps = buildWorkoutSteps([
      { id: "b1", name: "Fuerza", items: [note("n1"), ex("a"), ex("b"), note("n2")] },
    ]);
    expect(steps).toHaveLength(2);
    expect(steps[0].notes.map((n) => n.id)).toEqual(["n1"]);
    expect(steps[1].notes.map((n) => n.id)).toEqual(["n2"]);
  });
});

describe("workout time", () => {
  it("counts the seconds from start to finish", () => {
    expect(elapsedSeconds(1_000, 3_121_000)).toBe(3120);
    expect(elapsedSeconds(5_000, 1_000)).toBe(0);
  });

  it("shows the total time in minutes and hours", () => {
    expect(formatDuration(3120)).toBe("52 min");
    expect(formatDuration(3900)).toBe("1 h 05 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(20)).toBe("Menos de 1 min");
  });

  it("shows the running clock", () => {
    expect(formatClock(425)).toBe("07:05");
    expect(formatClock(3729)).toBe("1:02:09");
  });
});
