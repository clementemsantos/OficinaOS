import { z } from "zod";
/** Digits 1–9, left-to-right/top-to-bottom; each dot may be used once. */
export const unlockPatternSchema = z
  .string()
  .regex(/^(?:[1-9]{4,9})?$/, { error: "repair_record.pattern_invalid" })
  .refine((value) => new Set(value).size === value.length, {
    error: "repair_record.pattern_invalid",
  });

export function appendPatternPoint(pattern: string, point: number): string {
  let result = pattern;
  const digit = String(point);
  if (
    point < 1 ||
    point > 9 ||
    !Number.isInteger(point) ||
    pattern.includes(digit)
  ) {
    return pattern;
  }
  const last = Number(pattern.at(-1));
  if (last) {
    const from = [Math.floor((last - 1) / 3), (last - 1) % 3];
    const to = [Math.floor((point - 1) / 3), (point - 1) % 3];
    const row = (from[0] + to[0]) / 2;
    const col = (from[1] + to[1]) / 2;
    const middle = String(row * 3 + col + 1);
    if (
      Number.isInteger(row) &&
      Number.isInteger(col) &&
      !pattern.includes(middle)
    ) {
      result += middle;
    }
  }
  return result + digit;
}
