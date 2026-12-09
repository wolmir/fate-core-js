import type { Shifts } from "../core/ladder";

/** The four Fate Core action outcomes. */
export type Outcome = "fail" | "tie" | "succeed" | "succeed-with-style";

/** Classifies raw `shifts` (`< 0` fail, `0` tie, `1..2` succeed, `3+` succeed with style). */
export function classifyOutcome(shifts: Shifts): Outcome {
  if (shifts < 0) return "fail";
  if (shifts === 0) return "tie";
  if (shifts <= 2) return "succeed";
  return "succeed-with-style";
}
