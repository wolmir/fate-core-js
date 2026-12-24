import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { createAspect } from "../entities/aspects";
import { createCharacter } from "../entities/entity";
import type { Stunt } from "../entities/stunts";
import {
  advanceSkillByOne,
  gainMajorMilestoneRefresh,
  purchaseStuntOnMilestone,
  renameEntityAspect,
  swapSkillRanks,
  swapStunt,
} from "./advancement";

const stunt = (id: string): Stunt => ({
  id,
  name: `Stunt ${id}`,
  skillId: "fight",
  description: "Test",
  effect: { kind: "bonus", action: "attack", bonus: 2, condition: "test" },
});

describe("advancement (milestones)", () => {
  test("minor milestone: swap skills, rename non-high-concept, swap/buy stunt", () => {
    const hc = createAspect({
      id: "hc",
      name: "Wandering Mercenary",
      kind: "character",
      role: "high-concept",
    });
    const rel = createAspect({
      id: "rel",
      name: "I've Got Zird's Back",
      kind: "character",
      role: "phase-trio",
    });
    if (!isOk(hc) || !isOk(rel)) throw new Error("Setup failed");

    const pcRes = createCharacter({
      id: "cynere",
      name: "Cynere",
      aspects: [hc.value, rel.value],
      skills: {
        fight: 4,
        deceive: 2,
        rapport: 3,
        athletics: 2,
        notice: 2,
        stealth: 1,
        physique: 1,
        will: 1,
        empathy: 1,
      },
      stunts: [stunt("s1"), stunt("s2"), stunt("s3")],
    });
    if (!isOk(pcRes)) throw new Error("Setup failed");

    const swapped = swapSkillRanks(pcRes.value, "deceive", "rapport");
    expect(swapped.skills["deceive"]).toBe(3);
    expect(swapped.skills["rapport"]).toBe(2);

    const renamedRel = renameEntityAspect(
      swapped,
      "rel",
      "I Know Zird is Up to Something",
      "minor",
    );
    expect(isOk(renamedRel)).toBe(true);

    const blockedHc = renameEntityAspect(swapped, "hc", "New HC", "minor");
    expect(isErr(blockedHc)).toBe(true);
    if (isErr(blockedHc)) {
      expect(blockedHc.error.code).toBe("CANNOT_RENAME_HIGH_CONCEPT_ON_MINOR");
    }

    const swappedStunt = swapStunt(swapped, "s2", stunt("s2-alt"));
    expect(isOk(swappedStunt)).toBe(true);

    const boughtStunt = purchaseStuntOnMilestone(swapped, stunt("s4"), 3);
    expect(isOk(boughtStunt)).toBe(true);
    if (isOk(boughtStunt)) {
      expect(boughtStunt.value.fatePoints?.refresh).toBe(2);
    }
  });

  test("significant & major milestones enforce skill columns, skill cap, and refresh gain", () => {
    const hc = createAspect({
      id: "hc",
      name: "Ivory Shroud Disciple",
      kind: "character",
      role: "high-concept",
    });
    if (!isOk(hc)) throw new Error("Setup failed");

    const pcRes = createCharacter({
      id: "landon",
      name: "Landon",
      aspects: [hc.value],
      skills: {
        fight: 4,
        athletics: 3,
        physique: 3,
        notice: 2,
        will: 2,
        rapport: 2,
        provoke: 1,
        contacts: 1,
        stealth: 1,
        empathy: 1,
      },
    });
    if (!isOk(pcRes)) throw new Error("Setup failed");

    // Cannot exceed +4 cap on significant milestone
    const overCap = advanceSkillByOne(pcRes.value, "fight", {
      skillCap: 4,
      milestone: "significant",
    });
    expect(isErr(overCap)).toBe(true);
    if (isErr(overCap)) {
      expect(overCap.error.code).toBe("SKILL_CAP_EXCEEDED");
    }

    // Cannot violate column support (raising +2 -> +3 would leave 3 skills at +3 vs 2 at +2)
    const badColumn = advanceSkillByOne(pcRes.value, "notice", {
      skillCap: 4,
      milestone: "significant",
    });
    expect(isErr(badColumn)).toBe(true);
    if (isErr(badColumn)) {
      expect(badColumn.error.code).toBe("INVALID_SKILL_COLUMNS");
    }

    // Raising +1 -> +2 is valid (gives 4 at +2, 3 at +1? Wait: 4 at +2 vs 3 at +1 violates! Buying new +1 is valid)
    const buyNew = advanceSkillByOne(pcRes.value, "lore", {
      skillCap: 4,
      milestone: "significant",
    });
    expect(isOk(buyNew)).toBe(true);
    if (isOk(buyNew)) {
      expect(buyNew.value.skills["lore"]).toBe(1);
    }

    // Major milestone allows exceeding cap when column is supported, renaming HC, and +1 refresh
    const veteranRes = createCharacter({
      id: "veteran-landon",
      name: "Veteran Landon",
      aspects: [hc.value],
      skills: {
        fight: 4,
        athletics: 4,
        physique: 3,
        notice: 3,
        will: 2,
        rapport: 2,
        provoke: 2,
        contacts: 1,
        stealth: 1,
        empathy: 1,
        lore: 1,
      },
    });
    if (!isOk(veteranRes)) throw new Error("Setup failed");

    const pastCap = advanceSkillByOne(veteranRes.value, "fight", {
      skillCap: 4,
      milestone: "major",
    });
    expect(isOk(pastCap)).toBe(true);
    if (isOk(pastCap)) {
      expect(pastCap.value.skills["fight"]).toBe(5);
    }

    const renamedHc = renameEntityAspect(
      pcRes.value,
      "hc",
      "Former Ivory Shroud Disciple",
      "major",
    );
    expect(isOk(renamedHc)).toBe(true);

    const gainedRefresh = gainMajorMilestoneRefresh(pcRes.value);
    expect(isOk(gainedRefresh)).toBe(true);
    if (isOk(gainedRefresh)) {
      expect(gainedRefresh.value.fatePoints?.refresh).toBe(4);
      expect(gainedRefresh.value.fatePoints?.current).toBe(4);
    }
  });

  test("gainMajorMilestoneRefresh tops up current when below next refresh, preserves higher current, and errors without pool", () => {
    const lowCurrentRes = createCharacter({
      id: "low-fp",
      name: "Low FP",
      baseRefresh: 3,
      currentFatePoints: 1,
    });
    const highCurrentRes = createCharacter({
      id: "high-fp",
      name: "High FP",
      baseRefresh: 3,
      currentFatePoints: 5,
    });
    const npcRes = createCharacter({
      id: "npc-no-pool",
      name: "No Pool NPC",
      kind: "npc",
    });
    if (!isOk(lowCurrentRes) || !isOk(highCurrentRes) || !isOk(npcRes)) {
      throw new Error("Setup failed");
    }

    const toppedUp = gainMajorMilestoneRefresh(lowCurrentRes.value);
    expect(isOk(toppedUp)).toBe(true);
    if (isOk(toppedUp)) {
      expect(toppedUp.value.fatePoints?.refresh).toBe(4);
      expect(toppedUp.value.fatePoints?.current).toBe(4);
    }

    const preserved = gainMajorMilestoneRefresh(highCurrentRes.value);
    expect(isOk(preserved)).toBe(true);
    if (isOk(preserved)) {
      expect(preserved.value.fatePoints?.refresh).toBe(4);
      expect(preserved.value.fatePoints?.current).toBe(5);
    }

    const missingPool = gainMajorMilestoneRefresh(npcRes.value);
    expect(isErr(missingPool)).toBe(true);
    if (isErr(missingPool)) {
      expect(missingPool.error.code).toBe("MISSING_FATE_POINT_POOL");
    }
  });

  test("purchaseStuntOnMilestone uses stored baseRefresh for sequential purchases and stops at MIN_REFRESH", () => {
    const pcRes = createCharacter({
      id: "stunt-buyer",
      name: "Stunt Buyer",
      stunts: [stunt("s1"), stunt("s2"), stunt("s3")],
      baseRefresh: 3,
    });
    if (!isOk(pcRes)) throw new Error("Setup failed");

    const bought4 = purchaseStuntOnMilestone(pcRes.value, stunt("s4"));
    expect(isOk(bought4)).toBe(true);
    if (!isOk(bought4)) return;
    expect(bought4.value.fatePoints?.baseRefresh).toBe(3);
    expect(bought4.value.fatePoints?.refresh).toBe(2);

    const bought5 = purchaseStuntOnMilestone(bought4.value, stunt("s5"));
    expect(isOk(bought5)).toBe(true);
    if (!isOk(bought5)) return;
    expect(bought5.value.fatePoints?.baseRefresh).toBe(3);
    expect(bought5.value.fatePoints?.refresh).toBe(1);

    const blocked6 = purchaseStuntOnMilestone(bought5.value, stunt("s6"));
    expect(isErr(blocked6)).toBe(true);
    if (isErr(blocked6)) {
      expect(blocked6.error.code).toBe("REFRESH_BELOW_MINIMUM");
    }

    const refreshed = gainMajorMilestoneRefresh(bought5.value);
    expect(isOk(refreshed)).toBe(true);
    if (isOk(refreshed)) {
      expect(refreshed.value.fatePoints?.baseRefresh).toBe(4);
      expect(refreshed.value.fatePoints?.refresh).toBe(2);
    }
  });
});
