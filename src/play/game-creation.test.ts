import { describe, expect, test } from "bun:test";
import { createAspect } from "../entities/aspects";
import { createCharacter } from "../entities/entity";
import { DEFAULT_SKILL_CATALOG } from "../presets/fate-core";
import { createSupportingNpc } from "../presets/npcs";
import {
  addGameIssue,
  addImportantLocation,
  addImportantNpc,
  addPlayerCharacter,
  addSettingStunt,
  createGameSetup,
  finalizeGameCreation,
  getGameCreationStatus,
  removeGameIssue,
  setGameScale,
  setGameSetting,
  setGameSkillCatalog,
} from "./game-creation";
import { createScene } from "./scene";
import { beginScene } from "./session";

function must<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

const STANDARD_SKILLS = {
  lore: 4,
  investigate: 3,
  will: 3,
  athletics: 2,
  contacts: 2,
  notice: 2,
  deceive: 1,
  empathy: 1,
  rapport: 1,
  stealth: 1,
} as const;

describe("game creation workflow", () => {
  test("completes all six steps and finalizes into a runnable SessionState", () => {
    let game = must(createGameSetup({ id: "game-1", name: "Ash & Archive" }));

    expect(getGameCreationStatus(game).ready).toBe(false);
    expect(getGameCreationStatus(game).missing).toEqual([
      "setting",
      "scale",
      "issues",
      "characters",
    ]);

    game = must(
      setGameSetting(game, {
        name: "Sunken Library City",
        premise:
          "Librarians using forgotten knowledge to stop encroaching horrors.",
        tone: {
          proactive: "They raid sealed wings before catastrophes break loose.",
          competent: "Each archivist is an expert in lost lore and crisis response.",
          dramatic: "Every forbidden volume costs someone something personal.",
        },
      }),
    );

    game = must(
      setGameScale(game, {
        level: "local",
        description: "City-spanning occult mysteries.",
      }),
    );

    const issueAspect = must(
      createAspect({
        id: "asp-issue-1",
        name: "The Stacks Are Flooding",
        kind: "game",
      }),
    );
    game = must(
      addGameIssue(game, {
        id: "issue-1",
        kind: "current",
        aspect: issueAspect,
        description: "Lower vaults are submerging faster each tide.",
      }),
    );

    const locAspect = must(
      createAspect({
        id: "asp-loc-1",
        name: "Echoes Below Water",
        kind: "game",
      }),
    );
    game = must(
      addImportantLocation(game, {
        id: "loc-1",
        name: "The Flooded Vault",
        aspect: locAspect,
      }),
    );

    const npc = must(
      createSupportingNpc({
        id: "npc-1",
        name: "Keeper Maren",
        aspects: [
          must(
            createAspect({
              id: "asp-npc-1",
              name: "Blind Archivist Who Hears Everything",
              kind: "character",
              role: "high-concept",
            }),
          ),
        ],
        skills: { lore: 3, notice: 2, will: 2, empathy: 1, contacts: 1 },
      }),
    );
    game = must(addImportantNpc(game, npc));

    game = must(
      addSettingStunt(game, {
        id: "stunt-archive-1",
        name: "Cross-Reference",
        skillId: "lore",
        description: "+2 to Create an Advantage with Lore inside any library.",
        effect: {
          kind: "bonus",
          action: "create-advantage",
          bonus: 2,
          condition: "inside any library",
        },
      }),
    );

    const pc = must(
      createCharacter({
        id: "pc-1",
        name: "Iris Vale",
        skills: STANDARD_SKILLS,
        aspects: [
          must(
            createAspect({
              id: "asp-pc-1",
              name: "Keeper of Forbidden Margins",
              kind: "character",
              role: "high-concept",
            }),
          ),
        ],
      }),
    );
    game = must(addPlayerCharacter(game, pc));

    const status = getGameCreationStatus(game);
    expect(status.ready).toBe(true);
    expect(status.steps.npcsAndLocations).toBe(true);
    expect(status.steps.skillsAndStunts).toBe(true);

    const session = must(finalizeGameCreation(game));
    expect(session.id).toBe("game-1");
    expect(session.name).toBe("Ash & Archive");
    expect(session.gameAspects).toEqual([issueAspect]);
    expect(session.pcs).toHaveLength(1);
    expect(session.npcs).toHaveLength(1);
    expect(session.gmPool.current).toBe(1);

    const scene = must(createScene({ id: "scene-1", name: "Opening Dive" }));
    const started = must(beginScene(session, scene));
    expect(started.state.sceneNumber).toBe(1);
  });

  test("rejects incomplete finalizeGameCreation", () => {
    const game = must(createGameSetup({ id: "g2", name: "Incomplete" }));
    const res = finalizeGameCreation(game);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("GAME_CREATION_INCOMPLETE");
    }
  });

  test("guards against duplicate IDs and invalid inputs", () => {
    expect(createGameSetup({ id: "g3", name: "   " }).ok).toBe(false);

    let game = must(createGameSetup({ id: "g3", name: "Guards Test" }));
    expect(setGameSetting(game, { name: "", premise: "p" }).ok).toBe(false);
    expect(setGameSetting(game, { name: "n", premise: "" }).ok).toBe(false);
    expect(setGameScale(game, { level: "custom", startingRefresh: 0 }).ok).toBe(
      false,
    );
    expect(setGameScale(game, { level: "custom", freeStunts: -1 }).ok).toBe(
      false,
    );
    expect(setGameSkillCatalog(game, {}).ok).toBe(false);

    const asp = must(
      createAspect({ id: "a1", name: "Storm Coming", kind: "game" }),
    );
    game = must(addGameIssue(game, { id: "i1", kind: "impending", aspect: asp }));
    expect(addGameIssue(game, { id: "i1", kind: "current", aspect: asp }).ok).toBe(
      false,
    );
    expect(removeGameIssue(game, "missing").ok).toBe(false);
    game = must(removeGameIssue(game, "i1"));
    expect(game.issues).toHaveLength(0);

    expect(addImportantLocation(game, { id: "l1", name: "  ", aspect: asp }).ok).toBe(
      false,
    );
    game = must(
      addImportantLocation(game, { id: "l1", name: "Harbor", aspect: asp }),
    );
    expect(
      addImportantLocation(game, { id: "l1", name: "Harbor 2", aspect: asp }).ok,
    ).toBe(false);

    const npc = must(
      createSupportingNpc({
        id: "shared-id",
        name: "Rival",
        skills: { fight: 2, notice: 1, athletics: 1 },
      }),
    );
    game = must(addImportantNpc(game, npc));
    expect(addImportantNpc(game, npc).ok).toBe(false);
    expect(addPlayerCharacter(game, npc).ok).toBe(false);
  });

  test("validates PC skill pyramid against configured scale and allows opt-out", () => {
    let game = must(createGameSetup({ id: "g4", name: "Epic Game" }));
    game = must(setGameScale(game, { level: "epic" }));
    expect(game.scale?.startingRefresh).toBe(4);
    expect(game.scale?.freeStunts).toBe(4);

    const underScaledPc = must(
      createCharacter({
        id: "pc-1",
        name: "Iris",
        skills: STANDARD_SKILLS,
      }),
    );
    const rejected = addPlayerCharacter(game, underScaledPc);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.error.code).toBe("INVALID_SKILL_PYRAMID");
    }

    const allowed = addPlayerCharacter(game, underScaledPc, {
      validateSkills: false,
      validateRefresh: false,
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.ok && allowed.value.skillCatalog).toBe(DEFAULT_SKILL_CATALOG);
  });

  test("validates PC skills against skillCatalog and refresh against configured scale", () => {
    let game = must(createGameSetup({ id: "g5", name: "Validation Test" }));
    game = must(setGameScale(game, { level: "local" }));

    const unknownSkillPc = must(
      createCharacter({
        id: "pc-unknown-skill",
        name: "Caster",
        skills: {
          ...STANDARD_SKILLS,
          sorcery: 4,
          lore: 0,
        },
      }),
    );
    const badSkillRes = addPlayerCharacter(game, unknownSkillPc);
    expect(badSkillRes.ok).toBe(false);
    if (!badSkillRes.ok) {
      expect(badSkillRes.error.code).toBe("UNKNOWN_SKILL");
    }

    const badRefreshPc = must(
      createCharacter({
        id: "pc-bad-refresh",
        name: "Rich Hero",
        skills: STANDARD_SKILLS,
        baseRefresh: 4,
      }),
    );
    const badRefreshRes = addPlayerCharacter(game, badRefreshPc);
    expect(badRefreshRes.ok).toBe(false);
    if (!badRefreshRes.ok) {
      expect(badRefreshRes.error.code).toBe("INVALID_CHARACTER_REFRESH");
    }

    const validPc = must(
      createCharacter({
        id: "pc-valid",
        name: "Iris",
        skills: STANDARD_SKILLS,
        baseRefresh: 3,
      }),
    );
    expect(addPlayerCharacter(game, validPc).ok).toBe(true);
  });
});
