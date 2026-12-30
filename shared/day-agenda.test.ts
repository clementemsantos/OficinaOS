import { describe, expect, it } from "vitest";
import { agenda, dayBounds, shopDay } from "./day-agenda";

describe("Lisboa", () => {
  it.each([
    ["2027-03-28", 23],
    ["2027-10-31", 25],
  ] as const)("duração de %s", (day, hours) => {
    const { start, end } = dayBounds(day);
    expect(end.getTime() - start.getTime()).toBe(hours * 3_600_000);
    expect(shopDay(start)).toBe(day);
    expect(shopDay(new Date(start.getTime() - 1))).not.toBe(day);
  });
  it("respeita o prazo, a prioridade e a conclusão", () => {
    const a = { scheduledAt: "2027-05-01T10:00Z", dueAt: null };
    const b = { ...a, dueAt: "2027-05-01T15:00Z" };
    const c = { ...b, priority: "HIGH" };
    expect(
      agenda(
        [a, b, c, { ...a, completedAt: a.scheduledAt }],
        "2027-05-01",
        Date.parse("2027-05-01T12:00Z")
      )
    ).toEqual({ overdue: [a], open: [c, b], done: 1, percent: 25 });
  });
  it("aceita dias vazios", () =>
    expect(agenda([], "2027-01-01").percent).toBe(0));
});
