import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import {
  acceptCompel,
  concedeConflict,
  concedeGmConflict,
  createFatePointPool,
  createGmFatePool,
  endConflictFatePoints,
  endScene,
  recordGmCarryOver,
  recordHostileInvoke,
  refuseCompel,
  setRefresh,
  spendFatePoint,
  spendGmFatePoint,
  startGmScene,
  startScenario,
  startSession,
} from "./fate-points";

describe("fate-points (PC pool)", () => {
  test("defaults to refresh 3 and enforces minimum refresh of 1", () => {
    const pool = createFatePointPool();
    expect(isOk(pool)).toBe(true);
    if (isOk(pool)) {
      expect(pool.value).toEqual({
        current: 3,
        refresh: 3,
        baseRefresh: 3,
        pendingEndOfScene: 0,
        pendingEndOfConflict: 0,
      });
    }

    const tooLow = createFatePointPool({ refresh: 0 });
    expect(isErr(tooLow)).toBe(true);
    if (isErr(tooLow)) {
      expect(tooLow.error.code).toBe("REFRESH_BELOW_MINIMUM");
    }
  });

  test("spendFatePoint, acceptCompel, and refuseCompel", () => {
    const created = createFatePointPool({ refresh: 3, current: 1 });
    if (!isOk(created)) throw new Error("Expected ok");

    const spent = spendFatePoint(created.value, "invoke");
    expect(isOk(spent)).toBe(true);
    if (!isOk(spent)) throw new Error("Expected ok");
    expect(spent.value.state.current).toBe(0);
    expect(spent.value.events).toEqual([
      { type: "FatePointSpent", reason: "invoke", remaining: 0 },
    ]);

    const cannotSpend = spendFatePoint(spent.value.state, "stunt");
    expect(isErr(cannotSpend)).toBe(true);

    const cannotRefuse = refuseCompel(spent.value.state);
    expect(isErr(cannotRefuse)).toBe(true);

    const accepted = acceptCompel(spent.value.state);
    expect(accepted.state.current).toBe(1);

    const refused = refuseCompel(accepted.state);
    expect(isOk(refused)).toBe(true);
    if (isOk(refused)) {
      expect(refused.value.state.current).toBe(0);
    }
  });

  test("hostile invokes are escrowed until endScene", () => {
    const created = createFatePointPool({ refresh: 3, current: 1 });
    if (!isOk(created)) throw new Error("Expected ok");

    const hostile = recordHostileInvoke(created.value, 2);
    expect(isOk(hostile)).toBe(true);
    if (!isOk(hostile)) throw new Error("Expected ok");
    expect(hostile.value.state.current).toBe(1);
    expect(hostile.value.state.pendingEndOfScene).toBe(2);

    const ended = endScene(hostile.value.state);
    expect(ended.state.current).toBe(3);
    expect(ended.state.pendingEndOfScene).toBe(0);
    expect(ended.events).toEqual([
      { type: "SceneEnded", awardedFromHostileInvokes: 2, current: 3 },
    ]);
  });

  test("concedeConflict escrows 1 + consequences taken until conflict or scene end", () => {
    const created = createFatePointPool({ refresh: 3, current: 0 });
    if (!isOk(created)) throw new Error("Expected ok");

    const conceded = concedeConflict(created.value, 2);
    expect(isOk(conceded)).toBe(true);
    if (!isOk(conceded)) throw new Error("Expected ok");
    expect(conceded.value.state.current).toBe(0);
    expect(conceded.value.state.pendingEndOfConflict).toBe(3);

    const paidOnConflictEnd = endConflictFatePoints(conceded.value.state);
    expect(paidOnConflictEnd.state.current).toBe(3);
    expect(paidOnConflictEnd.state.pendingEndOfConflict).toBe(0);
    expect(paidOnConflictEnd.events).toEqual([
      { type: "ConflictEnded", awardedFromConcession: 3, current: 3 },
    ]);

    // Safety net: endScene also pays out escrowed concession points if conflict ended with scene
    const paidOnSceneEnd = endScene(conceded.value.state);
    expect(paidOnSceneEnd.state.current).toBe(3);
    expect(paidOnSceneEnd.state.pendingEndOfConflict).toBe(0);
  });

  test("startSession keeps surplus above refresh; startScenario resets to refresh", () => {
    const highPool = createFatePointPool({ refresh: 3, current: 5 });
    if (!isOk(highPool)) throw new Error("Expected ok");

    expect(startSession(highPool.value).state.current).toBe(5);
    expect(startScenario(highPool.value).state.current).toBe(3);

    const lowPool = createFatePointPool({ refresh: 3, current: 1 });
    if (!isOk(lowPool)) throw new Error("Expected ok");

    expect(startSession(lowPool.value).state.current).toBe(3);

    const updatedRefresh = setRefresh(lowPool.value, 2);
    expect(isOk(updatedRefresh)).toBe(true);
    if (isOk(updatedRefresh)) {
      expect(updatedRefresh.value.state.refresh).toBe(2);
    }
  });
});

describe("fate-points (GM pool)", () => {
  test("resets to 1 per PC plus carryOver from concessions or compels", () => {
    const gm = createGmFatePool(3);
    if (!isOk(gm)) throw new Error("Expected ok");
    expect(gm.value.current).toBe(3);

    const spent = spendGmFatePoint(gm.value);
    expect(isOk(spent)).toBe(true);
    if (!isOk(spent)) throw new Error("Expected ok");
    expect(spent.value.state.current).toBe(2);

    // Og took 2 consequences, Iorva took 3, and GM ends the scene (+1)
    const conceded = concedeGmConflict(spent.value.state, {
      npcConsequencesTaken: 5,
      endsScene: true,
    });
    expect(isOk(conceded)).toBe(true);
    if (!isOk(conceded)) throw new Error("Expected ok");
    expect(conceded.value.state.carryOver).toBe(6);

    const withCompel = recordGmCarryOver(conceded.value.state, 1);
    expect(isOk(withCompel)).toBe(true);
    if (!isOk(withCompel)) throw new Error("Expected ok");

    const nextScene = startGmScene(withCompel.value.state, 3);
    expect(isOk(nextScene)).toBe(true);
    if (isOk(nextScene)) {
      expect(nextScene.value.state.current).toBe(10);
      expect(nextScene.value.state.carryOver).toBe(0);
    }
  });
});
