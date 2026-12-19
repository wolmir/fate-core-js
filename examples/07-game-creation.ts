/**
 * Example 07: Game Creation Workflow
 *
 * Walks through the six Fate Core game creation steps from
 * `fate-core/game-creation.md` and finalizes into a runnable `SessionState`:
 *   1. Setting
 *   2. Scale
 *   3. Issues (current & impending)
 *   4. Important NPCs & Locations
 *   5. Skills & Stunts
 *   6. Character Creation -> Finalize into a Session
 *
 * Run with: bun examples/07-game-creation.ts
 */

import {
  addGameIssue,
  addImportantLocation,
  addImportantNpc,
  addPlayerCharacter,
  addSettingStunt,
  beginScene,
  createAspect,
  createCharacter,
  createGameSetup,
  createScene,
  createSupportingNpc,
  finalizeGameCreation,
  getGameCreationStatus,
  setGameScale,
  setGameSetting,
} from "../src";

function unwrap<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string; message: string } },
): T {
  if (!result.ok) {
    throw new Error(`[${result.error.code}] ${result.error.message}`);
  }
  return result.value;
}

// Initialize the workflow with the default 18 Fate Core skills
let game = unwrap(
  createGameSetup({
    id: "ash-and-archive",
    name: "Ash & Archive",
  }),
);

// 1. Setting
game = unwrap(
  setGameSetting(game, {
    name: "The Sunken Library City",
    premise:
      "Librarians using forgotten knowledge to stop encroaching horrors.",
    tone: {
      proactive: "Protagonists break into sealed wings before disasters surface.",
      competent: "Each character is a specialist trusted with forbidden lore.",
      dramatic: "Saving the archive always threatens something personal.",
    },
  }),
);

// 2. Scale
game = unwrap(
  setGameScale(game, {
    level: "local",
    description: "City-scale mysteries with escalating personal stakes.",
  }),
);

// 3. Issues
const currentIssue = unwrap(
  createAspect({
    id: "issue-flood-aspect",
    name: "The Stacks Are Flooding",
    kind: "game",
  }),
);
game = unwrap(
  addGameIssue(game, {
    id: "issue-flood",
    kind: "current",
    aspect: currentIssue,
    description: "Tidewater is climbing into the forbidden vaults.",
  }),
);

const impendingIssue = unwrap(
  createAspect({
    id: "issue-index-aspect",
    name: "The Missing Index Awakens",
    kind: "game",
  }),
);
game = unwrap(
  addGameIssue(game, {
    id: "issue-index",
    kind: "impending",
    aspect: impendingIssue,
    description: "Cataloged entities are rewriting their own entries.",
  }),
);

// 4. Important NPCs & Locations
const vaultAspect = unwrap(
  createAspect({
    id: "loc-vault-aspect",
    name: "Echoes Below Water",
    kind: "game",
  }),
);
game = unwrap(
  addImportantLocation(game, {
    id: "loc-flooded-vault",
    name: "The Flooded Vault",
    aspect: vaultAspect,
    description: "An underwater rotunda holding pre-cataclysm ledgers.",
  }),
);

const maren = unwrap(
  createSupportingNpc({
    id: "npc-maren",
    name: "Keeper Maren",
    aspects: [
      unwrap(
        createAspect({
          id: "maren-hc",
          name: "Blind Archivist Who Hears Everything",
          kind: "character",
          role: "high-concept",
        }),
      ),
    ],
    skills: {
      lore: 3,
      notice: 2,
      will: 2,
      contacts: 1,
      empathy: 1,
    },
  }),
);
game = unwrap(addImportantNpc(game, maren));

// 5. Skills & Stunts (adding a setting-specific stunt to the default catalog)
game = unwrap(
  addSettingStunt(game, {
    id: "stunt-margin-notes",
    name: "Margin Notes",
    skillId: "lore",
    description: "+2 to Create an Advantage with Lore while inside a library.",
    effect: {
      kind: "bonus",
      action: "create-advantage",
      bonus: 2,
      condition: "while inside a library",
    },
  }),
);

// 6. Character Creation
const iris = unwrap(
  createCharacter({
    id: "pc-iris",
    name: "Iris Vale",
    aspects: [
      unwrap(
        createAspect({
          id: "iris-hc",
          name: "Keeper of Forbidden Margins",
          kind: "character",
          role: "high-concept",
        }),
      ),
      unwrap(
        createAspect({
          id: "iris-trouble",
          name: "Curiosity Always Wins",
          kind: "character",
          role: "trouble",
        }),
      ),
    ],
    skills: {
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
    },
    stunts: [game.stunts[0]!],
  }),
);
game = unwrap(addPlayerCharacter(game, iris));

// Check readiness and finalize into a playable SessionState
const status = getGameCreationStatus(game);
console.log("Game Creation Status:", status);

const session = unwrap(finalizeGameCreation(game));
const openingScene = unwrap(
  createScene({
    id: "scene-01",
    name: "Lanterns in the Flooded Vault",
  }),
);
const live = unwrap(beginScene(session, openingScene));

console.log(`Started "${live.state.name}" — Scene #${live.state.sceneNumber}`);
console.log(
  "Game Aspects:",
  live.state.gameAspects.map((a) => a.name).join(" | "),
);
console.log("PCs:", live.state.pcs.map((p) => p.name).join(", "));
console.log("NPCs:", live.state.npcs.map((n) => n.name).join(", "));
console.log("GM Fate Points:", live.state.gmPool.current);
