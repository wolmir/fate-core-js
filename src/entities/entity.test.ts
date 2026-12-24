import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { createAspect, createBoost } from "./aspects";
import {
  absorbEntityHit,
  addEntityAspect,
  addEntityBoost,
  canEntityAbsorbHit,
  clearEntityStress,
  consumeEntityBoost,
  createCharacter,
  createFateEntity,
  getEntityAspects,
  removeEntityAspect,
} from "./entity";
import { createStressTrack } from "./stress";
import type { Stunt } from "./stunts";

const sampleStunt = (id: string): Stunt => ({
  id,
  name: `Stunt ${id}`,
  skillId: "fight",
  description: "Test stunt",
  effect: {
    kind: "bonus",
    action: "attack",
    bonus: 2,
    condition: "test",
  },
});

describe("entity (Bronze Rule / Fate Fractal)", () => {
  test("creates a minimal non-character entity (e.g., environmental hazard)", () => {
    const aspect = createAspect({
      id: "asp-fire",
      name: "Roaring Inferno",
      kind: "situation",
    });
    const track = createStressTrack("physical", 3);
    if (!isOk(aspect) || !isOk(track)) throw new Error("Setup failed");

    const hazard = createFateEntity({
      id: "burning-barn",
      name: "Burning Barn",
      kind: "zone",
      aspects: [aspect.value],
      skills: { physique: 3 },
      stressTracks: { physical: track.value },
    });

    expect(isOk(hazard)).toBe(true);
    if (isOk(hazard)) {
      expect(hazard.value.fatePoints).toBeUndefined();
      expect(hazard.value.consequences).toEqual([]);
      expect(hazard.value.stressTracks["physical"]?.boxes).toHaveLength(3);
    }
  });

  test("createCharacter derives stress tracks, consequence slots, and stunt-adjusted refresh", () => {
    const hc = createAspect({
      id: "hc-1",
      name: "Wandering Mercenary",
      kind: "character",
      role: "high-concept",
    });
    if (!isOk(hc)) throw new Error("Setup failed");

    const pc = createCharacter({
      id: "landon",
      name: "Landon",
      kind: "pc",
      aspects: [hc.value],
      skills: { physique: 5, will: 1 },
      stunts: [
        sampleStunt("s1"),
        sampleStunt("s2"),
        sampleStunt("s3"),
        sampleStunt("s4"),
      ],
    });

    expect(isOk(pc)).toBe(true);
    if (!isOk(pc)) throw new Error("Expected ok");

    expect(pc.value.fatePoints?.refresh).toBe(2);
    expect(pc.value.fatePoints?.current).toBe(2);
    expect(pc.value.stressTracks["physical"]?.boxes).toHaveLength(4);
    expect(pc.value.stressTracks["mental"]?.boxes).toHaveLength(3);
    expect(pc.value.consequences.map((c) => c.id)).toEqual([
      "mild",
      "moderate",
      "severe",
      "mild-physical",
    ]);
  });

  test("manages aspects, boosts, hit absorption, and clearing stress", () => {
    const pcResult = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { physique: 2 },
    });
    if (!isOk(pcResult)) throw new Error("Setup failed");
    let cynere = pcResult.value;

    const sitAspect = createAspect({
      id: "sit-1",
      name: "Cornered",
      kind: "situation",
    });
    if (!isOk(sitAspect)) throw new Error("Setup failed");
    cynere = addEntityAspect(cynere, sitAspect.value);
    expect(getEntityAspects(cynere)).toHaveLength(1);

    const boost = createBoost({ id: "bst-1", name: "Opening", ownerId: "cynere" });
    cynere = addEntityBoost(cynere, boost);
    const consumedBoost = consumeEntityBoost(cynere, "bst-1");
    expect(isOk(consumedBoost)).toBe(true);
    if (!isOk(consumedBoost)) throw new Error("Expected ok");
    cynere = consumedBoost.value.entity;
    expect(cynere.boosts).toHaveLength(0);

    expect(canEntityAbsorbHit(cynere, 5, "physical")).toBe(true);
    const hit = absorbEntityHit(cynere, {
      harmType: "physical",
      shifts: 5,
      stressBoxValue: 3,
      consequences: [{ slotId: "mild", aspectId: "con-1", name: "Bruised Ribs" }],
    });
    expect(isOk(hit)).toBe(true);
    if (!isOk(hit)) throw new Error("Expected ok");

    cynere = hit.value.entity;
    expect(getEntityAspects(cynere)).toHaveLength(2);
    expect(cynere.stressTracks["physical"]?.boxes[2]?.checked).toBe(true);

    const cleared = clearEntityStress(cynere);
    expect(cleared.stressTracks["physical"]?.boxes.every((b) => !b.checked)).toBe(
      true,
    );

    const removed = removeEntityAspect(cleared, "sit-1");
    expect(isOk(removed)).toBe(true);
    if (isOk(removed)) {
      expect(removed.value.aspects).toHaveLength(0);
    }

    const missingTrack = absorbEntityHit(cynere, {
      harmType: "wealth",
      shifts: 2,
    });
    expect(isErr(missingTrack)).toBe(true);
    if (isErr(missingTrack)) {
      expect(missingTrack.error.code).toBe("STRESS_TRACK_NOT_FOUND");
    }
  });

  test("createCharacter reads SkillDefinition.stressBonus from an optional catalog", () => {
    const customCatalog = {
      brawn: {
        id: "brawn",
        name: "Brawn",
        allowedActions: ["overcome", "create-advantage", "defend"] as const,
        usableUntrained: true,
        stressBonus: { trackId: "physical" },
      },
      focus: {
        id: "focus",
        name: "Focus",
        allowedActions: ["overcome", "create-advantage", "defend"] as const,
        usableUntrained: true,
        stressBonus: { trackId: "mental" },
      },
    };

    const pcRes = createCharacter({
      id: "monk",
      name: "Monk",
      catalog: customCatalog,
      skills: { brawn: 5, focus: 3 },
    });
    expect(isOk(pcRes)).toBe(true);
    if (!isOk(pcRes)) return;

    expect(pcRes.value.stressTracks["physical"]?.boxes).toHaveLength(4);
    expect(pcRes.value.stressTracks["mental"]?.boxes).toHaveLength(4);
    expect(pcRes.value.consequences.map((c) => c.id)).toEqual([
      "mild",
      "moderate",
      "severe",
      "mild-physical",
    ]);

    const overrideRes = createCharacter({
      id: "monk-override",
      name: "Monk Override",
      catalog: customCatalog,
      physicalSkillId: "physique",
      skills: { brawn: 5, focus: 3, physique: 0 },
    });
    expect(isOk(overrideRes)).toBe(true);
    if (isOk(overrideRes)) {
      expect(overrideRes.value.stressTracks["physical"]?.boxes).toHaveLength(2);
    }
  });
});
