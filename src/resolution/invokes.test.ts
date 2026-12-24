import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { createAspect, createBoost } from "../entities/aspects";
import { createCharacter } from "../entities/entity";
import { DEFAULT_SKILL_CATALOG } from "../presets/fate-core";
import {
  applyInvokes,
  getStuntBonus,
  resolveSkillForAction,
  resolveWithEntity,
} from "./invokes";

describe("invokes and stunt resolution", () => {
  test("resolveSkillForAction supports skill-swap stunts and rejects invalid swaps", () => {
    const zirdRes = createCharacter({
      id: "zird",
      name: "Zird",
      skills: { lore: 4, investigate: 1 },
      stunts: [
        {
          id: "stunt-arcane-sleuth",
          name: "Arcane Sleuth",
          skillId: "lore",
          description: "Use Lore instead of Investigate to Overcome magical mysteries.",
          effect: {
            kind: "skill-swap",
            action: "overcome",
            replacesSkillId: "investigate",
            condition: "When examining arcane clues",
          },
        },
      ],
    });
    expect(isOk(zirdRes)).toBe(true);
    if (!isOk(zirdRes)) return;

    const swapped = resolveSkillForAction(
      zirdRes.value,
      "investigate",
      "overcome",
      "stunt-arcane-sleuth",
      DEFAULT_SKILL_CATALOG,
    );
    expect(isOk(swapped)).toBe(true);
    if (isOk(swapped)) {
      expect(swapped.value.skillId).toBe("lore");
      expect(swapped.value.rating).toBe(4);
      expect(swapped.value.usedStuntOverride).toBe(true);
    }

    const wrongAction = resolveSkillForAction(
      zirdRes.value,
      "investigate",
      "attack",
      "stunt-arcane-sleuth",
      DEFAULT_SKILL_CATALOG,
    );
    expect(isErr(wrongAction)).toBe(true);
    if (isErr(wrongAction)) {
      expect(wrongAction.error.code).toBe("STUNT_NOT_APPLICABLE");
    }
  });

  test("applyInvokes consumes free invokes, Fate Points, and boosts immutably", () => {
    const asp1 = createAspect({
      id: "asp-high-ground",
      name: "High Ground",
      kind: "situation",
      freeInvokes: 1,
    });
    const asp2 = createAspect({
      id: "asp-darkness",
      name: "Pitch Black Alley",
      kind: "situation",
      freeInvokes: 0,
    });
    const cynereRes = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { fight: 4 },
      boosts: [createBoost({ id: "bst-momentum", name: "Lunging Momentum", ownerId: "cynere" })],
    });
    expect(isOk(asp1) && isOk(asp2) && isOk(cynereRes)).toBe(true);
    if (!isOk(asp1) || !isOk(asp2) || !isOk(cynereRes)) return;

    const applied = applyInvokes({
      pool: cynereRes.value.fatePoints,
      aspects: [asp1.value, asp2.value],
      entity: cynereRes.value,
      invokes: [
        { kind: "free-invoke", aspectId: "asp-high-ground" },
        { kind: "fate-point", aspectId: "asp-high-ground" },
        { kind: "boost", boostId: "bst-momentum" },
      ],
    });
    expect(isOk(applied)).toBe(true);
    if (!isOk(applied)) return;

    expect(applied.value.totalBonus).toBe(6);
    expect(applied.value.aspects[0]?.freeInvokes).toBe(0);
    expect(applied.value.pool?.current).toBe(2);
    expect(applied.value.entity?.boosts).toHaveLength(0);
    expect(applied.value.events).toHaveLength(1);
    // Original inputs remain untouched
    expect(asp1.value.freeInvokes).toBe(1);
    expect(cynereRes.value.fatePoints?.current).toBe(3);

    // Duplicate paid invoke on same aspect is rejected
    const dup = applyInvokes({
      pool: cynereRes.value.fatePoints,
      aspects: [asp2.value],
      invokes: [
        { kind: "fate-point", aspectId: "asp-darkness" },
        { kind: "fate-point", aspectId: "asp-darkness" },
      ],
    });
    expect(isErr(dup)).toBe(true);
    if (isErr(dup)) {
      expect(dup.error.code).toBe("DUPLICATE_PAID_INVOKE");
    }
  });

  test("resolveWithEntity combines stunt bonus, invokes, and action resolution", () => {
    const aspectRes = createAspect({
      id: "asp-riposte-opening",
      name: "Overextended Guard",
      kind: "situation",
      freeInvokes: 1,
    });
    const cynereRes = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { fight: 3 },
      stunts: [
        {
          id: "stunt-riposte",
          name: "Riposte",
          skillId: "fight",
          description: "+2 to Defend with Fight against melee attacks.",
          effect: {
            kind: "bonus",
            action: "defend",
            bonus: 2,
            condition: "Against melee attacks while armed",
          },
        },
      ],
    });
    expect(isOk(aspectRes) && isOk(cynereRes)).toBe(true);
    if (!isOk(aspectRes) || !isOk(cynereRes)) return;

    const bonusCheck = getStuntBonus(cynereRes.value, "fight", "defend", ["stunt-riposte"]);
    expect(isOk(bonusCheck)).toBe(true);
    if (isOk(bonusCheck)) expect(bonusCheck.value).toBe(2);

    const defended = resolveWithEntity(
      {
        action: "defend",
        entity: cynereRes.value,
        aspects: [aspectRes.value],
        skillId: "fight",
        roll: [0, 0, 0, 0], // +3 base +2 stunt +2 free invoke +2 FP = +9
        activeStuntIds: ["stunt-riposte"],
        invokes: [
          { kind: "free-invoke", aspectId: "asp-riposte-opening" },
          { kind: "fate-point", aspectId: "asp-riposte-opening" },
        ],
        opposition: {
          kind: "active",
          actorId: "drisban",
          skillId: "fight",
          rating: 4,
          roll: [1, 0, 0, 0], // +5
        },
        boostName: "Turned the Blade",
      },
      { catalog: DEFAULT_SKILL_CATALOG },
    );

    expect(isOk(defended)).toBe(true);
    if (!isOk(defended)) return;

    expect(defended.value.stuntBonus).toBe(2);
    expect(defended.value.invokeBonus).toBe(4);
    expect(defended.value.resolution.actorTotal).toBe(9);
    expect(defended.value.resolution.result).toBe("succeed-with-boost");
    expect(defended.value.entity.fatePoints?.current).toBe(2);
    expect(defended.value.aspects[0]?.freeInvokes).toBe(0);
  });

  test("applyInvokes and resolveWithEntity support 4dF reroll invokes", () => {
    const asp1 = createAspect({
      id: "asp-reroll",
      name: "Second Chance",
      kind: "situation",
      freeInvokes: 1,
    });
    const asp2 = createAspect({
      id: "asp-bonus",
      name: "Steady Stance",
      kind: "situation",
      freeInvokes: 0,
    });
    const pcRes = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { fight: 3 },
    });
    expect(isOk(asp1) && isOk(asp2) && isOk(pcRes)).toBe(true);
    if (!isOk(asp1) || !isOk(asp2) || !isOk(pcRes)) return;

    const applied = applyInvokes({
      pool: pcRes.value.fatePoints,
      aspects: [asp1.value, asp2.value],
      roll: [-1, -1, -1, -1],
      invokes: [
        { kind: "free-invoke", aspectId: "asp-reroll", effect: "reroll", reroll: [1, 1, 0, 0] },
        { kind: "fate-point", aspectId: "asp-bonus", effect: "bonus" },
      ],
    });
    expect(isOk(applied)).toBe(true);
    if (!isOk(applied)) return;
    expect(applied.value.totalBonus).toBe(2);
    expect(applied.value.roll).toEqual([1, 1, 0, 0]);
    expect(applied.value.rerollCount).toBe(1);
    expect(applied.value.pool?.current).toBe(2);

    const rngReroll = applyInvokes({
      aspects: [asp1.value],
      roll: [-1, -1, -1, -1],
      rng: () => 0.9,
      invokes: [{ kind: "free-invoke", aspectId: "asp-reroll", effect: "reroll" }],
    });
    expect(isOk(rngReroll)).toBe(true);
    if (isOk(rngReroll)) {
      expect(rngReroll.value.roll).toEqual([1, 1, 1, 1]);
      expect(rngReroll.value.totalBonus).toBe(0);
    }

    const dup = applyInvokes({
      pool: pcRes.value.fatePoints,
      aspects: [asp2.value],
      invokes: [
        { kind: "fate-point", aspectId: "asp-bonus", effect: "reroll", reroll: [1, 0, 0, 0] },
        { kind: "fate-point", aspectId: "asp-bonus", effect: "bonus" },
      ],
    });
    expect(isErr(dup)).toBe(true);
    if (isErr(dup)) {
      expect(dup.error.code).toBe("DUPLICATE_PAID_INVOKE");
    }

    const resolved = resolveWithEntity(
      {
        action: "overcome",
        entity: pcRes.value,
        aspects: [asp1.value],
        skillId: "fight",
        roll: [-1, -1, 0, 0],
        invokes: [
          { kind: "free-invoke", aspectId: "asp-reroll", effect: "reroll", reroll: [1, 1, 0, 0] },
        ],
        opposition: { kind: "passive", rank: 4 },
      },
      { catalog: DEFAULT_SKILL_CATALOG },
    );
    expect(isOk(resolved)).toBe(true);
    if (isOk(resolved)) {
      expect(resolved.value.invokeBonus).toBe(0);
      expect(resolved.value.resolution.actorTotal).toBe(5);
      expect(resolved.value.resolution.result).toBe("succeed");
    }
  });
});
