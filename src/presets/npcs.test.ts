import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { createAspect } from "../entities/aspects";
import {
  applyMobHit,
  createMainNpc,
  createNamelessMob,
  createNamelessNpc,
  createSupportingNpc,
  getMobSkillRating,
  splitMob,
} from "./npcs";

describe("SRD NPC presets", () => {
  test("createNamelessNpc builds average, fair, and good tiers", () => {
    const avg = createNamelessNpc({
      id: "tavern-keeper",
      name: "Tavern-Keeper",
      tier: "average",
      skills: { contacts: 1 },
    });
    expect(isOk(avg)).toBe(true);
    if (isOk(avg)) {
      expect(avg.value.stressTracks.stress?.boxes).toHaveLength(0);
      expect(avg.value.consequences).toHaveLength(0);
      expect(avg.value.fatePoints).toBeUndefined();
    }

    const fair = createNamelessNpc({
      id: "trained-thug",
      name: "Trained Thug",
      tier: "fair",
      skills: { fight: 2, athletics: 1, physique: 1 },
    });
    expect(isOk(fair)).toBe(true);
    if (isOk(fair)) {
      expect(fair.value.stressTracks.stress?.boxes).toHaveLength(1);
    }

    const good = createNamelessNpc({
      id: "court-mage",
      name: "Court Mage",
      tier: "good",
      skills: { lore: 3, deceive: 2, will: 1, empathy: 1 },
    });
    expect(isOk(good)).toBe(true);
    if (isOk(good)) {
      expect(good.value.stressTracks.stress?.boxes).toHaveLength(2);
    }
  });

  test("createNamelessNpc rejects invalid skill counts or >2 aspects", () => {
    const badSkills = createNamelessNpc({
      id: "bad-mook",
      name: "Bad Mook",
      tier: "average",
      skills: { fight: 2 },
    });
    expect(isErr(badSkills)).toBe(true);
    if (isErr(badSkills)) {
      expect(badSkills.error.code).toBe("INVALID_NAMELESS_SKILLS");
    }

    const a1 = createAspect({ id: "a1", name: "One", kind: "character" });
    const a2 = createAspect({ id: "a2", name: "Two", kind: "character" });
    const a3 = createAspect({ id: "a3", name: "Three", kind: "character" });
    expect(isOk(a1) && isOk(a2) && isOk(a3)).toBe(true);
    if (!isOk(a1) || !isOk(a2) || !isOk(a3)) return;

    const tooMany = createNamelessNpc({
      id: "crowded",
      name: "Crowded",
      tier: "average",
      aspects: [a1.value, a2.value, a3.value],
      skills: { notice: 1 },
    });
    expect(isErr(tooMany)).toBe(true);
    if (isErr(tooMany)) {
      expect(tooMany.error.code).toBe("TOO_MANY_NAMELESS_ASPECTS");
    }
  });

  test("createSupportingNpc enforces columns, derives stress, and sets mild/moderate consequences", () => {
    const teran = createSupportingNpc({
      id: "teran",
      name: "Teran the Swift",
      skills: { burglary: 5, stealth: 4, lore: 3, fight: 2, physique: 1 },
      includeModerateConsequence: true,
    });
    expect(isOk(teran)).toBe(true);
    if (isOk(teran)) {
      expect(teran.value.stressTracks.physical?.boxes).toHaveLength(3);
      expect(teran.value.stressTracks.mental?.boxes).toHaveLength(2);
      expect(teran.value.consequences.map((c) => c.id)).toEqual([
        "mild",
        "moderate",
      ]);
    }

    const brokenColumn = createSupportingNpc({
      id: "broken",
      name: "Broken Column",
      skills: { fight: 4, athletics: 3 },
    });
    expect(isErr(brokenColumn)).toBe(true);
    if (isErr(brokenColumn)) {
      expect(brokenColumn.error.code).toBe("INVALID_SKILL_COLUMNS");
    }
  });

  test("createMainNpc creates a full-sheet NPC without a PC FatePointPool", () => {
    const barathar = createMainNpc({
      id: "barathar",
      name: "Barathar",
      skills: { deceive: 6, fight: 6, physique: 1, will: 4 },
    });
    expect(isOk(barathar)).toBe(true);
    if (isOk(barathar)) {
      expect(barathar.value.kind).toBe("npc");
      expect(barathar.value.fatePoints).toBeUndefined();
      expect(barathar.value.stressTracks.physical?.boxes).toHaveLength(3);
      expect(barathar.value.stressTracks.mental?.boxes).toHaveLength(4);
      expect(barathar.value.consequences.map((c) => c.severity)).toEqual([
        "mild",
        "moderate",
        "severe",
      ]);
    }
  });

  test("createNamelessMob, getMobSkillRating, applyMobHit, and splitMob handle mobs and overflow", () => {
    const mobRes = createNamelessMob({
      id: "alley-thugs",
      name: "Street Thug",
      tier: "average",
      count: 6,
      skills: { fight: 1, notice: 1 },
    });
    expect(isOk(mobRes)).toBe(true);
    if (!isOk(mobRes)) return;

    expect(getMobSkillRating(mobRes.value, "fight")).toBe(6);
    const groupsRes = splitMob(mobRes.value, [3, 3]);
    expect(isOk(groupsRes)).toBe(true);
    if (!isOk(groupsRes)) return;

    const groupA = groupsRes.value[0];
    expect(groupA).toBeDefined();
    if (!groupA) return;
    expect(getMobSkillRating(groupA, "fight")).toBe(3);

    const afterHit = applyMobHit(groupA, 2);
    expect(isOk(afterHit)).toBe(true);
    if (isOk(afterHit)) {
      expect(afterHit.value.takenOutNow).toBe(2);
      expect(afterHit.value.remainingCount).toBe(1);
      expect(getMobSkillRating(afterHit.value.mob, "fight")).toBe(1);
    }

    const fairMobRes = createNamelessMob({
      id: "guards",
      name: "Gate Guard",
      tier: "fair",
      count: 2,
      skills: { fight: 2, notice: 1 },
    });
    expect(isOk(fairMobRes)).toBe(true);
    if (!isOk(fairMobRes)) return;

    const fairHit = applyMobHit(fairMobRes.value, 3);
    expect(isOk(fairHit)).toBe(true);
    if (isOk(fairHit)) {
      expect(fairHit.value.takenOutNow).toBe(1);
      expect(fairHit.value.remainingCount).toBe(1);
      expect(
        fairHit.value.mob.members[0]?.stressTracks.stress?.boxes[0]?.checked,
      ).toBe(true);
    }
  });
});
