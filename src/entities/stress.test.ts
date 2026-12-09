import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import {
  clearStressTrack,
  createStressTrack,
  deriveStressBoxCount,
  findLowestAvailableBox,
  getHighestAvailableBox,
  markStressBox,
} from "./stress";

describe("stress", () => {
  test("deriveStressBoxCount follows Fate Core Physique/Will rules", () => {
    expect(deriveStressBoxCount(0)).toBe(2);
    expect(deriveStressBoxCount(1)).toBe(3);
    expect(deriveStressBoxCount(2)).toBe(3);
    expect(deriveStressBoxCount(3)).toBe(4);
    expect(deriveStressBoxCount(5)).toBe(4);
    expect(deriveStressBoxCount(3, 1)).toBe(5);
  });

  test("marks boxes, finds lowest available box, and clears at end of conflict", () => {
    const created = createStressTrack("physical", 4);
    if (!isOk(created)) throw new Error("Expected ok");
    expect(created.value.boxes.map((b) => b.value)).toEqual([1, 2, 3, 4]);

    // Check off 1 and 3, leaving 2 and 4 (Landon's example in resolving-attacks.md)
    const after1 = markStressBox(created.value, 1);
    if (!isOk(after1)) throw new Error("Expected ok");
    const after3 = markStressBox(after1.value, 3);
    if (!isOk(after3)) throw new Error("Expected ok");

    expect(findLowestAvailableBox(after3.value, 3)).toBe(4);
    expect(getHighestAvailableBox(after3.value)).toBe(4);

    const alreadyChecked = markStressBox(after3.value, 3);
    expect(isErr(alreadyChecked)).toBe(true);
    if (isErr(alreadyChecked)) {
      expect(alreadyChecked.error.code).toBe("STRESS_BOX_ALREADY_CHECKED");
    }

    const cleared = clearStressTrack(after3.value);
    expect(cleared.boxes.every((b) => !b.checked)).toBe(true);
  });
});
