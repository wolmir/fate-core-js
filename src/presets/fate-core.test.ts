import { describe, expect, test } from "bun:test";
import { DEFAULT_SKILL_CATALOG, DEFAULT_SKILLS } from "./fate-core";

describe("fate-core preset", () => {
  test("includes all 18 default skills with expected action permissions", () => {
    expect(DEFAULT_SKILLS).toHaveLength(18);
    expect(Object.keys(DEFAULT_SKILL_CATALOG)).toHaveLength(18);

    expect(DEFAULT_SKILL_CATALOG["fight"]?.allowedActions).toEqual([
      "overcome",
      "create-advantage",
      "attack",
      "defend",
    ]);
    expect(DEFAULT_SKILL_CATALOG["shoot"]?.allowedActions).toEqual([
      "overcome",
      "create-advantage",
      "attack",
    ]);
    expect(DEFAULT_SKILL_CATALOG["provoke"]?.allowedActions).toEqual([
      "overcome",
      "create-advantage",
      "attack",
    ]);
    expect(DEFAULT_SKILL_CATALOG["physique"]?.stressBonus).toEqual({
      trackId: "physical",
    });
    expect(DEFAULT_SKILL_CATALOG["will"]?.stressBonus).toEqual({
      trackId: "mental",
    });
  });
});
