import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { DEFAULT_SKILL_CATALOG } from "../presets/fate-core";
import {
  canUseSkillForAction,
  getSkillRating,
  validateSkillColumns,
  validateSkillPyramid,
} from "./skills";

describe("skills", () => {
  test("getSkillRating defaults untrained skills to Mediocre (+0) unless restricted", () => {
    const ratings = { lore: 4, crafts: 3 };
    expect(getSkillRating(ratings, "lore", DEFAULT_SKILL_CATALOG)).toEqual({
      ok: true,
      value: 4,
    });
    expect(getSkillRating(ratings, "stealth", DEFAULT_SKILL_CATALOG)).toEqual({
      ok: true,
      value: 0,
    });

    const magicCatalog = {
      ...DEFAULT_SKILL_CATALOG,
      arcana: {
        id: "arcana",
        name: "Arcana",
        allowedActions: ["overcome", "create-advantage"] as const,
        usableUntrained: false,
      },
    };
    const restricted = getSkillRating(ratings, "arcana", magicCatalog);
    expect(isErr(restricted)).toBe(true);
    if (isErr(restricted)) {
      expect(restricted.error.code).toBe("SKILL_UNAVAILABLE_UNTRAINED");
    }
  });

  test("canUseSkillForAction checks allowedActions", () => {
    const fight = DEFAULT_SKILL_CATALOG["fight"];
    const burglary = DEFAULT_SKILL_CATALOG["burglary"];
    if (!fight || !burglary) throw new Error("Missing default skills");

    expect(canUseSkillForAction(fight, "attack")).toBe(true);
    expect(canUseSkillForAction(burglary, "attack")).toBe(false);
  });

  test("validateSkillPyramid accepts Zird's standard Great (+4) pyramid and rejects invalid shapes", () => {
    const zirdRatings = {
      lore: 4,
      crafts: 3,
      rapport: 3,
      athletics: 2,
      will: 2,
      investigate: 2,
      fight: 1,
      resources: 1,
      contacts: 1,
      notice: 1,
    };
    expect(isOk(validateSkillPyramid(zirdRatings))).toBe(true);

    const twoPeaks = { ...zirdRatings, will: 4 };
    const invalid = validateSkillPyramid(twoPeaks);
    expect(isErr(invalid)).toBe(true);
    if (isErr(invalid)) {
      expect(invalid.error.code).toBe("INVALID_SKILL_PYRAMID");
    }
  });

  test("validateSkillColumns enforces column support, cap, and 20-point budget", () => {
    const validColumns = {
      lore: 4,
      crafts: 3,
      rapport: 3,
      athletics: 2,
      will: 2,
      investigate: 2,
      fight: 1,
      resources: 1,
      contacts: 1,
      notice: 1,
    };
    expect(isOk(validateSkillColumns(validColumns))).toBe(true);

    // Unsupported +3 (2 skills at +3, only 1 skill at +2)
    const unsupported = {
      lore: 4,
      crafts: 3,
      rapport: 3,
      athletics: 2,
      fight: 1,
      resources: 1,
      contacts: 1,
    };
    const result = validateSkillColumns(unsupported);
    expect(isErr(result)).toBe(true);
    if (isErr(result)) {
      expect(result.error.code).toBe("INVALID_SKILL_COLUMNS");
    }
  });
});
