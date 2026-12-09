import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { DEFAULT_SKILL_CATALOG } from "../presets/fate-core";
import {
  resolveAttack,
  resolveCreateAdvantage,
  resolveDefend,
  resolveOvercome,
} from "./resolve";

describe("resolve (4x4 actions & outcomes)", () => {
  test("resolveOvercome handles fail, tie, succeed, and succeed-with-style", () => {
    const base = {
      actorId: "landon",
      skillId: "athletics",
      rating: 3,
      opposition: { kind: "passive" as const, rank: 4 },
    };

    const fail = resolveOvercome({ ...base, roll: [0, 0, 0, 0] });
    expect(isOk(fail)).toBe(true);
    if (isOk(fail)) expect(fail.value.result).toBe("fail-or-serious-cost");

    const tie = resolveOvercome({ ...base, roll: [1, 0, 0, 0] });
    expect(isOk(tie)).toBe(true);
    if (isOk(tie)) expect(tie.value.result).toBe("succeed-at-minor-cost");

    const succeed = resolveOvercome({ ...base, roll: [1, 1, 0, 0] });
    expect(isOk(succeed)).toBe(true);
    if (isOk(succeed)) expect(succeed.value.result).toBe("succeed");

    const style = resolveOvercome({
      ...base,
      roll: [1, 1, 1, 1],
      boostId: "bst-1",
      boostName: "Vaulting Momentum",
    });
    expect(isOk(style)).toBe(true);
    if (isOk(style) && style.value.result === "succeed-with-boost") {
      expect(style.value.boost.name).toBe("Vaulting Momentum");
    }
  });

  test("resolveCreateAdvantage distinguishes new-aspect vs existing-aspect", () => {
    // New aspect: tie => boost, succeed with style => 2 free invokes
    const tieNew = resolveCreateAdvantage({
      mode: "new-aspect",
      actorId: "zird",
      skillId: "rapport",
      rating: 3,
      roll: [1, 0, 0, 0],
      opposition: { kind: "passive", rank: 4 },
      aspectId: "asp-1",
      aspectName: "Loose Lipped",
    });
    expect(isOk(tieNew)).toBe(true);
    if (isOk(tieNew)) {
      expect(tieNew.value.result).toBe("tie-boost");
    }

    const styleNew = resolveCreateAdvantage({
      mode: "new-aspect",
      actorId: "cynere",
      skillId: "athletics",
      rating: 4,
      roll: [1, 0, 0, 0],
      opposition: {
        kind: "active",
        actorId: "golem",
        skillId: "athletics",
        rating: 2,
        roll: [0, 0, 0, 0],
      },
      aspectId: "asp-2",
      aspectName: "Cluttered Floor",
    });
    expect(isOk(styleNew)).toBe(true);
    if (isOk(styleNew) && styleNew.value.result === "succeed-new-aspect") {
      expect(styleNew.value.aspect.freeInvokes).toBe(2);
    }

    // Existing aspect: tie => +1 free invoke, fail => opponent gets 1 free invoke
    const tieExisting = resolveCreateAdvantage({
      mode: "existing-aspect",
      actorId: "zird",
      skillId: "empathy",
      rating: 2,
      roll: [0, 0, 0, 0],
      opposition: { kind: "passive", rank: 2 },
      aspectId: "asp-existing",
    });
    expect(isOk(tieExisting)).toBe(true);
    if (isOk(tieExisting) && tieExisting.value.result === "add-free-invokes") {
      expect(tieExisting.value.freeInvokesAdded).toBe(1);
    }

    const failExisting = resolveCreateAdvantage({
      mode: "existing-aspect",
      actorId: "zird",
      skillId: "empathy",
      rating: 1,
      roll: [0, 0, 0, 0],
      opposition: { kind: "passive", rank: 2 },
      aspectId: "asp-existing",
    });
    expect(isOk(failExisting)).toBe(true);
    if (isOk(failExisting)) {
      expect(failExisting.value.result).toBe("fail-opponent-free-invoke");
    }
  });

  test("resolveAttack and resolveDefend handle hits, boosts, and shift-for-boost trade", () => {
    const attackStyle = resolveAttack({
      actorId: "cynere",
      skillId: "fight",
      rating: 3,
      roll: [1, 1, 0, 0],
      modifiers: 2, // invoke Infamous Girl With Sword
      opposition: {
        kind: "active",
        actorId: "drisban",
        skillId: "fight",
        rating: 4,
        roll: [-1, 0, 0, 0],
      },
      tradeShiftForBoost: true,
      boostName: "Flashing Blade",
    });
    expect(isOk(attackStyle)).toBe(true);
    if (isOk(attackStyle) && attackStyle.value.result === "hit") {
      expect(attackStyle.value.shifts).toBe(4);
      expect(attackStyle.value.hitShifts).toBe(3);
      expect(attackStyle.value.boost?.name).toBe("Flashing Blade");
    }

    const defendTie = resolveDefend({
      actorId: "zird",
      skillId: "will",
      rating: 2,
      roll: [1, 1, 0, 0],
      opposition: {
        kind: "active",
        actorId: "skortch",
        skillId: "provoke",
        rating: 3,
        roll: [1, 0, 0, 0],
      },
      boostName: "Momentarily Tripped Up",
    });
    expect(isOk(defendTie)).toBe(true);
    if (isOk(defendTie) && defendTie.value.result === "tie-opponent-boost") {
      expect(defendTie.value.opponentBoost.ownerId).toBe("skortch");
      expect(defendTie.value.opponentBoost.name).toBe("Momentarily Tripped Up");
    }
  });

  test("enforces skill action permissions when catalog is provided", () => {
    const invalid = resolveAttack(
      {
        actorId: "cynere",
        skillId: "burglary",
        rating: 2,
        roll: [0, 0, 0, 0],
        opposition: { kind: "passive", rank: 1 },
      },
      { catalog: DEFAULT_SKILL_CATALOG },
    );
    expect(isErr(invalid)).toBe(true);
    if (isErr(invalid)) {
      expect(invalid.error.code).toBe("SKILL_ACTION_NOT_ALLOWED");
    }

    const overridden = resolveAttack(
      {
        actorId: "cynere",
        skillId: "burglary",
        rating: 2,
        roll: [0, 0, 0, 0],
        opposition: { kind: "passive", rank: 1 },
      },
      { catalog: DEFAULT_SKILL_CATALOG, allowActionOverride: true },
    );
    expect(isOk(overridden)).toBe(true);
  });
});
