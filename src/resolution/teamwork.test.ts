import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { createCharacter } from "../entities/entity";
import { combineSkills } from "./teamwork";

describe("teamwork", () => {
  test("combines skills using highest rating +1 per Average (+1+) helper", () => {
    const cynere = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { athletics: 4 },
    });
    const landon = createCharacter({
      id: "landon",
      name: "Landon",
      skills: { athletics: 3 },
    });
    const zird = createCharacter({
      id: "zird",
      name: "Zird",
      skills: { athletics: 1 },
    });
    const bystander = createCharacter({
      id: "bystander",
      name: "Bystander",
      skills: {}, // Mediocre (+0) -> does not add +1
    });

    if (!isOk(cynere) || !isOk(landon) || !isOk(zird) || !isOk(bystander)) {
      throw new Error("Setup failed");
    }

    const combined = combineSkills(
      [landon.value, cynere.value, zird.value, bystander.value],
      "athletics",
    );
    expect(isOk(combined)).toBe(true);
    if (isOk(combined)) {
      expect(combined.value.leadEntityId).toBe("cynere");
      expect(combined.value.baseRating).toBe(4);
      expect(combined.value.teamworkBonus).toBe(2);
      expect(combined.value.effectiveRating).toBe(6);
      expect(combined.value.helperIds).toEqual(["landon", "zird"]);
    }

    const empty = combineSkills([], "athletics");
    expect(isErr(empty)).toBe(true);
  });
});
