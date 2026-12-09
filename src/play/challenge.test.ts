import { describe, expect, test } from "bun:test";
import { isOk } from "../core/result";
import { resolveOvercome } from "../resolution/resolve";
import {
  createChallenge,
  isChallengeComplete,
  resolveChallengeGoal,
} from "./challenge";

describe("challenge", () => {
  test("resolves linked overcome goals and collects boosts", () => {
    const created = createChallenge({
      id: "sanctify-inn",
      name: "Sanctify the Inn",
      goals: [
        {
          id: "barricade",
          description: "Board up the inn",
          skillId: "crafts",
          oppositionRank: 3,
        },
        {
          id: "ritual",
          description: "Complete the Qirik ritual",
          skillId: "lore",
          oppositionRank: 3,
        },
      ],
    });
    if (!isOk(created)) throw new Error("Setup failed");
    expect(isChallengeComplete(created.value)).toBe(false);

    const res1 = resolveOvercome({
      actorId: "zird",
      skillId: "crafts",
      rating: 3,
      roll: [1, 1, 1, 0],
      opposition: { kind: "passive", rank: 3 },
      boostName: "Solid Barricades",
    });
    if (!isOk(res1)) throw new Error("Setup failed");

    const step1 = resolveChallengeGoal(created.value, "barricade", res1.value);
    if (!isOk(step1)) throw new Error("Expected ok");
    expect(step1.value.availableBoosts).toHaveLength(1);
    expect(isChallengeComplete(step1.value)).toBe(false);

    const res2 = resolveOvercome({
      actorId: "zird",
      skillId: "lore",
      rating: 4,
      roll: [0, 0, 0, 0],
      opposition: { kind: "passive", rank: 3 },
    });
    if (!isOk(res2)) throw new Error("Setup failed");

    const step2 = resolveChallengeGoal(step1.value, "ritual", res2.value);
    if (!isOk(step2)) throw new Error("Expected ok");
    expect(isChallengeComplete(step2.value)).toBe(true);
  });
});
