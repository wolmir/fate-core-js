import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";

/** Single box on a stress track (value `1..N`). */
export interface StressBox {
  readonly value: number;
  readonly checked: boolean;
}

/** Named stress track (e.g., `"physical"`, `"mental"`, or a custom track). */
export interface StressTrack {
  readonly id: string;
  readonly boxes: readonly StressBox[];
}

export type StressError =
  | DomainError<"INVALID_BOX_COUNT">
  | DomainError<"STRESS_BOX_NOT_FOUND">
  | DomainError<"STRESS_BOX_ALREADY_CHECKED">;

/** Derives Fate Core stress box count from a skill rating (`+0`→2, `+1..+2`→3, `+3+`→4) plus `bonusBoxes`. */
export function deriveStressBoxCount(
  skillRating: LadderRank,
  bonusBoxes = 0,
): number {
  let skillBonus = 0;
  if (skillRating >= 3) {
    skillBonus = 2;
  } else if (skillRating >= 1) {
    skillBonus = 1;
  }
  return Math.max(0, 2 + skillBonus + bonusBoxes);
}

/** Creates an unchecked `StressTrack` with `boxCount` boxes numbered `1..boxCount`. */
export function createStressTrack(
  id: string,
  boxCount = 2,
): Result<StressTrack, StressError> {
  if (!Number.isInteger(boxCount) || boxCount < 0) {
    return err({
      code: "INVALID_BOX_COUNT",
      message: "Stress box count must be a non-negative integer.",
    });
  }

  const boxes: StressBox[] = [];
  for (let value = 1; value <= boxCount; value += 1) {
    boxes.push({ value, checked: false });
  }

  return ok({ id, boxes });
}

export function findLowestAvailableBox(
  track: StressTrack,
  shifts: number,
): number | undefined {
  for (const box of track.boxes) {
    if (!box.checked && box.value >= shifts) {
      return box.value;
    }
  }
  return undefined;
}

export function getHighestAvailableBox(track: StressTrack): number {
  let highest = 0;
  for (const box of track.boxes) {
    if (!box.checked && box.value > highest) {
      highest = box.value;
    }
  }
  return highest;
}

export function markStressBox(
  track: StressTrack,
  boxValue: number,
): Result<StressTrack, StressError> {
  const index = track.boxes.findIndex((box) => box.value === boxValue);
  if (index === -1) {
    return err({
      code: "STRESS_BOX_NOT_FOUND",
      message: `Stress track "${track.id}" has no ${boxValue}-shift box.`,
    });
  }

  const target = track.boxes[index];
  if (!target || target.checked) {
    return err({
      code: "STRESS_BOX_ALREADY_CHECKED",
      message: `Stress box ${boxValue} on track "${track.id}" is already checked.`,
    });
  }

  const boxes = track.boxes.map((box, i) =>
    i === index ? { ...box, checked: true } : box,
  );
  return ok({ ...track, boxes });
}

export function clearStressTrack(track: StressTrack): StressTrack {
  return {
    ...track,
    boxes: track.boxes.map((box) =>
      box.checked ? { ...box, checked: false } : box,
    ),
  };
}
