import { describe, expect, test } from "bun:test";
import type { DiceRoll } from "../core/dice";
import { applyMobHit, createNamelessMob } from "../presets/npcs";
import { resolveAttack } from "../resolution/resolve";
import {
  applyWeaponAndArmor,
  resolveAttackWithWeaponAndArmor,
} from "./weapon-armor";

const ZERO_ROLL: DiceRoll = [0, 0, 0, 0];

describe("Weapon and Armor Ratings (Extras)", () => {
  test("rejects negative or non-integer weapon and armor ratings", () => {
    const base = resolveAttack({
      actorId: "pc-1",
      skillId: "fight",
      rating: 3,
      roll: ZERO_ROLL,
      opposition: { kind: "passive", rank: 1 },
    });
    expect(base.ok).toBe(true);
    if (!base.ok) return;

    const negWeapon = applyWeaponAndArmor(base.value, { weaponRating: -1 });
    expect(negWeapon.ok).toBe(false);
    if (!negWeapon.ok) {
      expect(negWeapon.error.code).toBe("INVALID_WEAPON_RATING");
    }

    const floatArmor = applyWeaponAndArmor(base.value, { armorRating: 1.5 });
    expect(floatArmor.ok).toBe(false);
    if (!floatArmor.ok) {
      expect(floatArmor.error.code).toBe("INVALID_ARMOR_RATING");
    }
  });

  test("misses are unaffected by weapon and armor ratings", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 1,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 3 },
      },
      { weaponRating: 4, armorRating: 2 },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.result).toBe("miss");
    expect(res.value.hitShifts).toBe(0);
  });

  test("ties without a weapon remain a tie-boost even if defender has armor", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 2,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 2 },
        boostId: "boost-tie",
      },
      { weaponRating: 0, armorRating: 3 },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.result).toBe("tie-boost");
    expect(res.value.hitShifts).toBe(0);
    if (res.value.result === "tie-boost") {
      expect(res.value.boost.id).toBe("boost-tie");
      expect(res.value.boost.ownerId).toBe("pc-1");
    }
  });

  test("ties with a weapon inflict weaponRating shifts (before armor) instead of a boost", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 2,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 2 },
      },
      { weaponRating: 3, armorRating: 1 },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.outcome).toBe("tie");
    expect(res.value.result).toBe("hit");
    expect(res.value.hitShifts).toBe(2);
  });

  test("SRD benchmark: Weapon:4 tie takes out 4 Average nameless NPCs via applyMobHit", () => {
    const attack = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 2,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 2 },
      },
      { weaponRating: 4 },
    );
    expect(attack.ok).toBe(true);
    if (!attack.ok) return;
    expect(attack.value.result).toBe("hit");
    expect(attack.value.hitShifts).toBe(4);

    const mobRes = createNamelessMob({
      id: "mob-thugs",
      name: "Thugs",
      tier: "average",
      count: 5,
      skills: { fight: 1 },
    });
    expect(mobRes.ok).toBe(true);
    if (!mobRes.ok) return;

    const hitRes = applyMobHit(mobRes.value, attack.value.hitShifts);
    expect(hitRes.ok).toBe(true);
    if (!hitRes.ok) return;
    expect(hitRes.value.takenOutNow).toBe(4);
    expect(hitRes.value.remainingCount).toBe(1);
  });

  test("weapon tie reduced to 0 or below by armor deals no harm and yields a boost", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 2,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 2 },
        boostId: "boost-glancing",
        boostName: "Off Balance",
      },
      { weaponRating: 2, armorRating: 3 },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.result).toBe("tie-boost");
    expect(res.value.hitShifts).toBe(0);
    if (res.value.result === "tie-boost") {
      expect(res.value.boost.id).toBe("boost-glancing");
      expect(res.value.boost.name).toBe("Off Balance");
      expect(res.value.boost.ownerId).toBe("pc-1");
    }
  });

  test("successful hit applies rawShifts + weaponRating - armorRating", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 4,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 2 },
      },
      { weaponRating: 2, armorRating: 1 },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.result).toBe("hit");
    expect(res.value.hitShifts).toBe(3); // 2 + 2 - 1
  });

  test("armor reducing a successful hit to <= 0 deals no harm and grants a boost", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 3,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 1 },
        boostId: "boost-armor-0",
        boostName: "Ringing Ears",
      },
      { weaponRating: 1, armorRating: 4 }, // 2 + 1 - 4 = -1
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.outcome).toBe("succeed");
    expect(res.value.result).toBe("tie-boost");
    expect(res.value.hitShifts).toBe(0);
    if (res.value.result === "tie-boost") {
      expect(res.value.boost.id).toBe("boost-armor-0");
      expect(res.value.boost.name).toBe("Ringing Ears");
      expect(res.value.boost.ownerId).toBe("pc-1");
    }
  });

  test("preserves boost from succeed-with-style tradeShiftForBoost", () => {
    const res = resolveAttackWithWeaponAndArmor(
      {
        actorId: "pc-1",
        skillId: "fight",
        rating: 5,
        roll: ZERO_ROLL,
        opposition: { kind: "passive", rank: 2 },
        tradeShiftForBoost: true,
        boostId: "boost-style",
      },
      { weaponRating: 2, armorRating: 1 }, // (3 - 1) + 2 - 1 = 3
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.result).toBe("hit");
    expect(res.value.hitShifts).toBe(3);
    if (res.value.result === "hit") {
      expect(res.value.boost?.id).toBe("boost-style");
    }
  });
});
