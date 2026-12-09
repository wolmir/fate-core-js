import { describe, expect, test } from "bun:test";
import { formatDiceRoll, roll4dF, rollDie, sumRoll } from "./dice";

function sequenceRng(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const val = values[index];
    index += 1;
    if (val === undefined) {
      throw new Error("RNG sequence exhausted");
    }
    return val;
  };
}

describe("dice", () => {
  test("rollDie maps [0, 1) into equal thirds for -1, 0, +1", () => {
    expect(rollDie(() => 0)).toBe(-1);
    expect(rollDie(() => 0.33)).toBe(-1);
    expect(rollDie(() => 0.34)).toBe(0);
    expect(rollDie(() => 0.66)).toBe(0);
    expect(rollDie(() => 0.67)).toBe(1);
    expect(rollDie(() => 0.999)).toBe(1);
  });

  test("roll4dF, sumRoll, and formatDiceRoll with deterministic RNG", () => {
    const roll = roll4dF(sequenceRng([0.1, 0.8, 0.9, 0.7]));
    expect(roll).toEqual([-1, 1, 1, 1]);
    expect(sumRoll(roll)).toBe(2);
    expect(formatDiceRoll(roll)).toBe("-+++");
  });

  test("handles extreme rolls (-4 and +4) and all-zero roll", () => {
    expect(sumRoll([-1, -1, -1, -1])).toBe(-4);
    expect(formatDiceRoll([-1, -1, -1, -1])).toBe("----");

    expect(sumRoll([1, 1, 1, 1])).toBe(4);
    expect(formatDiceRoll([1, 1, 1, 1])).toBe("++++");

    expect(sumRoll([0, 0, 0, 0])).toBe(0);
    expect(formatDiceRoll([0, 0, 0, 0])).toBe("0000");
  });
});
