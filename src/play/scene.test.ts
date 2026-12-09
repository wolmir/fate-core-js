import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import {
  canMoveFreely,
  connectZones,
  createScene,
  createZone,
  moveEntity,
  placeEntityInZone,
} from "./scene";

describe("scene & zones", () => {
  test("allows free movement between unobstructed adjacent zones and blocks barrier/distant moves", () => {
    const floor = createZone({ id: "floor", name: "Warehouse Floor" });
    const crates = createZone({ id: "crates", name: "Stacked Crates" });
    const loft = createZone({ id: "loft", name: "Second Floor Loft" });
    if (!isOk(floor) || !isOk(crates) || !isOk(loft)) {
      throw new Error("Setup failed");
    }

    const sceneRes = createScene({
      id: "warehouse",
      name: "Dockside Warehouse",
      zones: [floor.value, crates.value, loft.value],
    });
    if (!isOk(sceneRes)) throw new Error("Setup failed");

    const conn1 = connectZones(sceneRes.value, {
      fromZoneId: "floor",
      toZoneId: "crates",
    });
    if (!isOk(conn1)) throw new Error("Setup failed");

    const conn2 = connectZones(conn1.value, {
      fromZoneId: "crates",
      toZoneId: "loft",
      barrierRank: 2,
    });
    if (!isOk(conn2)) throw new Error("Setup failed");

    const placed = placeEntityInZone(conn2.value, "cynere", "floor");
    if (!isOk(placed)) throw new Error("Setup failed");

    expect(canMoveFreely(placed.value, "cynere", "crates")).toBe(true);
    expect(canMoveFreely(placed.value, "cynere", "loft")).toBe(false);

    const freeMove = moveEntity(placed.value, "cynere", "crates");
    expect(isOk(freeMove)).toBe(true);
    if (!isOk(freeMove)) throw new Error("Expected ok");

    const blockedMove = moveEntity(freeMove.value, "cynere", "loft");
    expect(isErr(blockedMove)).toBe(true);
    if (isErr(blockedMove)) {
      expect(blockedMove.error.code).toBe("MOVEMENT_REQUIRES_OVERCOME");
    }

    const overcomeMove = moveEntity(freeMove.value, "cynere", "loft", {
      overcomeSucceeded: true,
    });
    expect(isOk(overcomeMove)).toBe(true);
    if (isOk(overcomeMove)) {
      expect(overcomeMove.value.entityLocations["cynere"]).toBe("loft");
    }
  });
});
