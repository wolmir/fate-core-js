import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import {
  addStunt,
  calculateStuntRefreshCost,
  computeEffectiveRefresh,
  createStunt,
  removeStunt,
  type Stunt,
} from "./stunts";

const warmaster: Stunt = {
  id: "warmaster",
  name: "Warmaster",
  skillId: "fight",
  description: "+2 to Fight when creating an advantage against a fighting style.",
  effect: {
    kind: "bonus",
    action: "create-advantage",
    bonus: 2,
    condition: "opponent has a fighting style or weakness to exploit",
  },
};

function makeStunt(id: string): Stunt {
  return { ...warmaster, id, name: `Stunt ${id}` };
}

describe("stunts", () => {
  test("createStunt validates name", () => {
    const valid = createStunt({ ...warmaster, name: "  Warmaster  " });
    expect(isOk(valid)).toBe(true);
    if (isOk(valid)) {
      expect(valid.value.name).toBe("Warmaster");
    }

    const empty = createStunt({ ...warmaster, name: "   " });
    expect(isErr(empty)).toBe(true);
  });

  test("calculates refresh cost (first 3 free, minimum refresh 1)", () => {
    expect(calculateStuntRefreshCost(0)).toEqual({ ok: true, value: 0 });
    expect(calculateStuntRefreshCost(3)).toEqual({ ok: true, value: 0 });
    expect(calculateStuntRefreshCost(4)).toEqual({ ok: true, value: 1 });
    expect(calculateStuntRefreshCost(5)).toEqual({ ok: true, value: 2 });

    expect(computeEffectiveRefresh(3, 3)).toEqual({ ok: true, value: 3 });
    expect(computeEffectiveRefresh(3, 4)).toEqual({ ok: true, value: 2 });
    expect(computeEffectiveRefresh(3, 5)).toEqual({ ok: true, value: 1 });

    const tooMany = computeEffectiveRefresh(3, 6);
    expect(isErr(tooMany)).toBe(true);
    if (isErr(tooMany)) {
      expect(tooMany.error.code).toBe("REFRESH_BELOW_MINIMUM");
    }
  });

  test("addStunt and removeStunt enforce uniqueness and refresh floor", () => {
    let list: readonly Stunt[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const added = addStunt(list, makeStunt(`s-${i}`), { baseRefresh: 3 });
      expect(isOk(added)).toBe(true);
      if (!isOk(added)) throw new Error("Expected ok");
      list = added.value;
    }
    expect(list).toHaveLength(5);

    const sixth = addStunt(list, makeStunt("s-6"), { baseRefresh: 3 });
    expect(isErr(sixth)).toBe(true);

    const dup = addStunt(list, makeStunt("s-1"));
    expect(isErr(dup)).toBe(true);
    if (isErr(dup)) {
      expect(dup.error.code).toBe("DUPLICATE_STUNT_ID");
    }

    const removed = removeStunt(list, "s-3");
    expect(isOk(removed)).toBe(true);
    if (isOk(removed)) {
      expect(removed.value).toHaveLength(4);
    }
  });
});
