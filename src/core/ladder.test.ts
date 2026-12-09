import { describe, expect, test } from "bun:test";
import {
  computeShifts,
  formatLadderRank,
  formatSignedRank,
  getLadderAdjective,
  LADDER_RANKS,
} from "./ladder";

describe("ladder", () => {
  test("standard ladder adjectives and ranks", () => {
    expect(LADDER_RANKS.Terrible).toBe(-2);
    expect(LADDER_RANKS.Mediocre).toBe(0);
    expect(LADDER_RANKS.Great).toBe(4);
    expect(LADDER_RANKS.Legendary).toBe(8);

    expect(getLadderAdjective(0)).toBe("Mediocre");
    expect(getLadderAdjective(4)).toBe("Great");
    expect(getLadderAdjective(9)).toBeUndefined();
  });

  test("formats ranks with signs and optional custom labels", () => {
    expect(formatSignedRank(0)).toBe("+0");
    expect(formatSignedRank(4)).toBe("+4");
    expect(formatSignedRank(-2)).toBe("-2");

    expect(formatLadderRank(4)).toBe("Great (+4)");
    expect(formatLadderRank(0)).toBe("Mediocre (+0)");
    expect(formatLadderRank(-2)).toBe("Terrible (-2)");
    expect(formatLadderRank(9)).toBe("+9");
    expect(formatLadderRank(-3)).toBe("-3");
    expect(formatLadderRank(9, { 9: "Zounds!" })).toBe("Zounds! (+9)");
  });

  test("computes shifts as total minus opposition", () => {
    expect(computeShifts(5, 4)).toBe(1);
    expect(computeShifts(4, 4)).toBe(0);
    expect(computeShifts(2, 4)).toBe(-2);
  });
});
