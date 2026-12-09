import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import {
  addFreeInvokes,
  consumeFreeInvoke,
  createAspect,
  createBoost,
  promoteBoostToAspect,
} from "./aspects";

describe("aspects", () => {
  test("creates an aspect and validates name and freeInvokes", () => {
    const valid = createAspect({
      id: "asp-1",
      name: "  Infamous Girl With Sword  ",
      kind: "character",
      role: "high-concept",
      attachedTo: "cynere",
    });
    expect(isOk(valid)).toBe(true);
    if (isOk(valid)) {
      expect(valid.value.name).toBe("Infamous Girl With Sword");
      expect(valid.value.freeInvokes).toBe(0);
      expect(valid.value.role).toBe("high-concept");
    }

    const emptyName = createAspect({
      id: "asp-2",
      name: "   ",
      kind: "situation",
    });
    expect(isErr(emptyName)).toBe(true);
    if (isErr(emptyName)) {
      expect(emptyName.error.code).toBe("EMPTY_ASPECT_NAME");
    }

    const negativeInvokes = createAspect({
      id: "asp-3",
      name: "On Fire",
      kind: "situation",
      freeInvokes: -1,
    });
    expect(isErr(negativeInvokes)).toBe(true);
  });

  test("adds and consumes free invokes without mutating original aspect", () => {
    const created = createAspect({
      id: "asp-1",
      name: "Cluttered Floor",
      kind: "situation",
      freeInvokes: 1,
    });
    if (!isOk(created)) throw new Error("Expected ok");

    const added = addFreeInvokes(created.value, 2);
    expect(isOk(added)).toBe(true);
    if (!isOk(added)) throw new Error("Expected ok");
    expect(added.value.freeInvokes).toBe(3);
    expect(created.value.freeInvokes).toBe(1);

    const consumed = consumeFreeInvoke(created.value);
    expect(isOk(consumed)).toBe(true);
    if (!isOk(consumed)) throw new Error("Expected ok");
    expect(consumed.value.freeInvokes).toBe(0);

    const depleted = consumeFreeInvoke(consumed.value);
    expect(isErr(depleted)).toBe(true);
    if (isErr(depleted)) {
      expect(depleted.error.code).toBe("NO_FREE_INVOKES_REMAINING");
    }
  });

  test("creates boosts (named or unnamed) and promotes boost to situation aspect", () => {
    const unnamedBoost = createBoost({ id: "bst-1", ownerId: "cynere" });
    expect(unnamedBoost.name).toBeUndefined();

    const namedBoost = createBoost({
      id: "bst-2",
      name: "A Little Off-Balance",
      ownerId: "cynere",
      attachedTo: "drisban",
    });

    const promoted = promoteBoostToAspect(namedBoost, {
      id: "asp-promoted",
      freeInvokesFromAction: 1,
    });
    expect(isOk(promoted)).toBe(true);
    if (isOk(promoted)) {
      expect(promoted.value.kind).toBe("situation");
      expect(promoted.value.name).toBe("A Little Off-Balance");
      expect(promoted.value.freeInvokes).toBe(2);
      expect(promoted.value.attachedTo).toBe("drisban");
    }

    const unnamedPromotedWithoutName = promoteBoostToAspect(unnamedBoost, {
      id: "asp-fail",
      freeInvokesFromAction: 1,
    });
    expect(isErr(unnamedPromotedWithoutName)).toBe(true);
  });
});
