import { err, ok, type DomainError, type Result } from "../core/result";
import type { Aspect, EntityId } from "../entities/aspects";
import type { FateEntity } from "../entities/entity";
import {
  DEFAULT_PYRAMID,
  validateSkillPyramid,
  type SkillCatalog,
  type SkillError,
  type SkillPyramid,
} from "../entities/skills";
import {
  addStunt,
  computeEffectiveRefresh,
  createStunt,
  DEFAULT_FREE_STUNTS,
  type Stunt,
  type StuntError,
} from "../entities/stunts";
import { DEFAULT_SKILL_CATALOG } from "../presets/fate-core";
import {
  createSession,
  type SessionError,
  type SessionState,
} from "./session";

/** Framing notes aligned with Fate Core's three core principles. */
export interface GameToneNotes {
  readonly proactive?: string;
  readonly competent?: string;
  readonly dramatic?: string;
}

/** Setting definition describing the world around the protagonists. */
export interface GameSetting {
  readonly name: string;
  readonly premise: string;
  readonly tone?: GameToneNotes;
}

/** Broad story scale options from Fate Core game creation. */
export type GameScaleLevel = "personal" | "local" | "epic" | "custom";

/** Game scale rules that guide starting Refresh, stunts, and skill pyramid. */
export interface GameScale {
  readonly level: GameScaleLevel;
  readonly startingRefresh: number;
  readonly skillPyramid: SkillPyramid;
  readonly freeStunts: number;
  readonly description?: string;
}

/** Whether a game issue is an immediate threat or a looming pressure. */
export type GameIssueKind = "current" | "impending";

/** Setting-level threat or pressure represented by an `Aspect`. */
export interface GameIssue {
  readonly id: string;
  readonly kind: GameIssueKind;
  readonly aspect: Aspect;
  readonly description?: string;
}

/** Important setting location represented with an identifying `Aspect`. */
export interface GameLocation {
  readonly id: string;
  readonly name: string;
  readonly aspect: Aspect;
  readonly description?: string;
}

/** Immutable state accumulated across the six Fate Core game-creation steps. */
export interface GameCreationState {
  readonly id: string;
  readonly name: string;
  readonly setting?: GameSetting;
  readonly scale?: GameScale;
  readonly issues: readonly GameIssue[];
  readonly npcs: readonly FateEntity[];
  readonly locations: readonly GameLocation[];
  readonly skillCatalog: SkillCatalog;
  readonly stunts: readonly Stunt[];
  readonly pcs: readonly FateEntity[];
}

export type GameCreationError =
  | SkillError
  | StuntError
  | SessionError
  | DomainError<"EMPTY_GAME_NAME">
  | DomainError<"EMPTY_SETTING_NAME">
  | DomainError<"EMPTY_SETTING_PREMISE">
  | DomainError<"INVALID_SCALE_REFRESH">
  | DomainError<"INVALID_SCALE_FREE_STUNTS">
  | DomainError<"DUPLICATE_ISSUE_ID">
  | DomainError<"ISSUE_NOT_FOUND">
  | DomainError<"EMPTY_LOCATION_NAME">
  | DomainError<"DUPLICATE_LOCATION_ID">
  | DomainError<"DUPLICATE_ENTITY_ID">
  | DomainError<"INVALID_PC_KIND">
  | DomainError<"EMPTY_SKILL_CATALOG">
  | DomainError<"UNKNOWN_SKILL">
  | DomainError<"INVALID_CHARACTER_REFRESH">
  | DomainError<"GAME_CREATION_INCOMPLETE">;

export interface CreateGameSetupInput {
  readonly id: string;
  readonly name: string;
  readonly skillCatalog?: SkillCatalog;
}

export interface SetGameSettingInput {
  readonly name: string;
  readonly premise: string;
  readonly tone?: GameToneNotes;
}

export interface SetGameScaleInput {
  readonly level: GameScaleLevel;
  readonly startingRefresh?: number;
  readonly skillPyramid?: SkillPyramid;
  readonly freeStunts?: number;
  readonly description?: string;
}

export interface AddGameIssueInput {
  readonly id: string;
  readonly kind: GameIssueKind;
  readonly aspect: Aspect;
  readonly description?: string;
}

export interface AddImportantLocationInput {
  readonly id: string;
  readonly name: string;
  readonly aspect: Aspect;
  readonly description?: string;
}

export interface AddPlayerCharacterOptions {
  /** Validate the PC's skills against the game's `skillCatalog` and `GameScale` pyramid (default `true` when scale is set). */
  readonly validateSkills?: boolean;
  /** Validate the PC's Refresh against the configured `GameScale` (default `true` when scale is set). */
  readonly validateRefresh?: boolean;
}

/** Completion status across the six Fate Core game-creation steps. */
export interface GameCreationStatus {
  readonly ready: boolean;
  readonly steps: {
    readonly setting: boolean;
    readonly scale: boolean;
    readonly issues: boolean;
    readonly npcsAndLocations: boolean;
    readonly skillsAndStunts: boolean;
    readonly characters: boolean;
  };
  readonly missing: readonly string[];
}

const SCALE_DEFAULTS: Readonly<
  Record<GameScaleLevel, Omit<GameScale, "level" | "description">>
> = {
  personal: {
    startingRefresh: 3,
    skillPyramid: DEFAULT_PYRAMID,
    freeStunts: DEFAULT_FREE_STUNTS,
  },
  local: {
    startingRefresh: 3,
    skillPyramid: DEFAULT_PYRAMID,
    freeStunts: DEFAULT_FREE_STUNTS,
  },
  epic: {
    startingRefresh: 4,
    skillPyramid: { 5: 1, 4: 2, 3: 3, 2: 4, 1: 5 },
    freeStunts: 4,
  },
  custom: {
    startingRefresh: 3,
    skillPyramid: DEFAULT_PYRAMID,
    freeStunts: DEFAULT_FREE_STUNTS,
  },
};

/** Creates a new `GameCreationState` initialized with `DEFAULT_SKILL_CATALOG` unless overridden. */
export function createGameSetup(
  input: CreateGameSetupInput,
): Result<GameCreationState, GameCreationError> {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_GAME_NAME",
      message: "Game name cannot be empty.",
    });
  }

  return ok({
    id: input.id,
    name: trimmedName,
    issues: [],
    npcs: [],
    locations: [],
    skillCatalog: input.skillCatalog ?? DEFAULT_SKILL_CATALOG,
    stunts: [],
    pcs: [],
  });
}

/** Step 1: Sets the game's setting name, premise, and optional tone framing notes. */
export function setGameSetting(
  state: GameCreationState,
  input: SetGameSettingInput,
): Result<GameCreationState, GameCreationError> {
  const name = input.name.trim();
  if (name.length === 0) {
    return err({
      code: "EMPTY_SETTING_NAME",
      message: "Setting name cannot be empty.",
    });
  }

  const premise = input.premise.trim();
  if (premise.length === 0) {
    return err({
      code: "EMPTY_SETTING_PREMISE",
      message: "Setting premise cannot be empty.",
    });
  }

  const setting: GameSetting = {
    name,
    premise,
    ...(input.tone !== undefined ? { tone: input.tone } : {}),
  };

  return ok({ ...state, setting });
}

/** Step 2: Sets the game's scale and optional overrides for Refresh, skill pyramid, and free stunts. */
export function setGameScale(
  state: GameCreationState,
  input: SetGameScaleInput,
): Result<GameCreationState, GameCreationError> {
  const defaults = SCALE_DEFAULTS[input.level];
  const startingRefresh = input.startingRefresh ?? defaults.startingRefresh;
  if (!Number.isInteger(startingRefresh) || startingRefresh < 1) {
    return err({
      code: "INVALID_SCALE_REFRESH",
      message: "Starting refresh must be an integer >= 1.",
    });
  }

  const freeStunts = input.freeStunts ?? defaults.freeStunts;
  if (!Number.isInteger(freeStunts) || freeStunts < 0) {
    return err({
      code: "INVALID_SCALE_FREE_STUNTS",
      message: "Free stunts must be a non-negative integer.",
    });
  }

  const skillPyramid = input.skillPyramid ?? defaults.skillPyramid;
  const description = input.description?.trim();

  const scale: GameScale = {
    level: input.level,
    startingRefresh,
    skillPyramid,
    freeStunts,
    ...(description ? { description } : {}),
  };

  return ok({ ...state, scale });
}

/** Step 3: Adds a current or impending setting issue backed by an `Aspect`. */
export function addGameIssue(
  state: GameCreationState,
  input: AddGameIssueInput,
): Result<GameCreationState, GameCreationError> {
  if (state.issues.some((issue) => issue.id === input.id)) {
    return err({
      code: "DUPLICATE_ISSUE_ID",
      message: `Issue "${input.id}" already exists in game "${state.name}".`,
    });
  }

  const description = input.description?.trim();
  const issue: GameIssue = {
    id: input.id,
    kind: input.kind,
    aspect: input.aspect,
    ...(description ? { description } : {}),
  };

  return ok({
    ...state,
    issues: [...state.issues, issue],
  });
}

/** Removes a game issue by its ID. */
export function removeGameIssue(
  state: GameCreationState,
  issueId: string,
): Result<GameCreationState, GameCreationError> {
  const index = state.issues.findIndex((issue) => issue.id === issueId);
  if (index === -1) {
    return err({
      code: "ISSUE_NOT_FOUND",
      message: `Issue "${issueId}" not found in game "${state.name}".`,
    });
  }

  return ok({
    ...state,
    issues: [
      ...state.issues.slice(0, index),
      ...state.issues.slice(index + 1),
    ],
  });
}

function hasEntityId(state: GameCreationState, id: EntityId): boolean {
  return (
    state.pcs.some((entity) => entity.id === id) ||
    state.npcs.some((entity) => entity.id === id)
  );
}

/** Step 4a: Registers an important NPC entity for the game. */
export function addImportantNpc(
  state: GameCreationState,
  npc: FateEntity,
): Result<GameCreationState, GameCreationError> {
  if (hasEntityId(state, npc.id)) {
    return err({
      code: "DUPLICATE_ENTITY_ID",
      message: `Entity "${npc.id}" already exists in game "${state.name}".`,
    });
  }

  return ok({
    ...state,
    npcs: [...state.npcs, npc],
  });
}

/** Step 4b: Registers an important location and its defining `Aspect`. */
export function addImportantLocation(
  state: GameCreationState,
  input: AddImportantLocationInput,
): Result<GameCreationState, GameCreationError> {
  const name = input.name.trim();
  if (name.length === 0) {
    return err({
      code: "EMPTY_LOCATION_NAME",
      message: "Location name cannot be empty.",
    });
  }

  if (state.locations.some((loc) => loc.id === input.id)) {
    return err({
      code: "DUPLICATE_LOCATION_ID",
      message: `Location "${input.id}" already exists in game "${state.name}".`,
    });
  }

  const description = input.description?.trim();
  const location: GameLocation = {
    id: input.id,
    name,
    aspect: input.aspect,
    ...(description ? { description } : {}),
  };

  return ok({
    ...state,
    locations: [...state.locations, location],
  });
}

/** Step 5a: Replaces the game's skill catalog (must contain at least one skill). */
export function setGameSkillCatalog(
  state: GameCreationState,
  skillCatalog: SkillCatalog,
): Result<GameCreationState, GameCreationError> {
  if (Object.keys(skillCatalog).length === 0) {
    return err({
      code: "EMPTY_SKILL_CATALOG",
      message: "Skill catalog must define at least one skill.",
    });
  }

  return ok({ ...state, skillCatalog });
}

/** Step 5b: Adds a setting-level stunt available to characters in the game. */
export function addSettingStunt(
  state: GameCreationState,
  stunt: Stunt,
): Result<GameCreationState, GameCreationError> {
  const validStunt = createStunt(stunt);
  if (!validStunt.ok) return validStunt;

  const updated = addStunt(state.stunts, validStunt.value);
  if (!updated.ok) return updated;

  return ok({ ...state, stunts: updated.value });
}

/** Step 6: Adds a player character, optionally validating its skills, catalog membership, and Refresh against the game's `GameScale`. */
export function addPlayerCharacter(
  state: GameCreationState,
  pc: FateEntity,
  options: AddPlayerCharacterOptions = {},
): Result<GameCreationState, GameCreationError> {
  if (pc.kind !== "pc") {
    return err({
      code: "INVALID_PC_KIND",
      message: `Expected entity kind "pc" for "${pc.name}", got "${pc.kind}".`,
    });
  }

  if (hasEntityId(state, pc.id)) {
    return err({
      code: "DUPLICATE_ENTITY_ID",
      message: `Entity "${pc.id}" already exists in game "${state.name}".`,
    });
  }

  const shouldValidateSkills =
    options.validateSkills ?? state.scale !== undefined;
  if (shouldValidateSkills) {
    for (const [skillId, rating] of Object.entries(pc.skills)) {
      if (rating !== 0 && state.skillCatalog[skillId] === undefined) {
        return err({
          code: "UNKNOWN_SKILL",
          message: `Skill "${skillId}" on "${pc.name}" is not in game "${state.name}"'s skill catalog.`,
        });
      }
    }

    if (state.scale) {
      const pyramidCheck = validateSkillPyramid(
        pc.skills,
        state.scale.skillPyramid,
      );
      if (!pyramidCheck.ok) return pyramidCheck;
    }
  }

  const shouldValidateRefresh = options.validateRefresh ?? true;
  if (shouldValidateRefresh && state.scale && pc.fatePoints) {
    const expectedRefreshRes = computeEffectiveRefresh(
      state.scale.startingRefresh,
      pc.stunts.length,
      state.scale.freeStunts,
    );
    if (!expectedRefreshRes.ok) return expectedRefreshRes;

    if (
      pc.fatePoints.refresh !== expectedRefreshRes.value ||
      (pc.fatePoints.baseRefresh !== undefined &&
        pc.fatePoints.baseRefresh !== state.scale.startingRefresh)
    ) {
      return err({
        code: "INVALID_CHARACTER_REFRESH",
        message: `Character "${pc.name}" has Refresh ${pc.fatePoints.refresh}, expected ${expectedRefreshRes.value} for scale "${state.scale.level}" (startingRefresh ${state.scale.startingRefresh}, freeStunts ${state.scale.freeStunts}).`,
      });
    }
  }

  return ok({
    ...state,
    pcs: [...state.pcs, pc],
  });
}

/** Reports which of the six Fate Core game-creation steps are complete and what is still missing. */
export function getGameCreationStatus(
  state: GameCreationState,
): GameCreationStatus {
  const setting = state.setting !== undefined;
  const scale = state.scale !== undefined;
  const issues = state.issues.length > 0;
  const npcsAndLocations =
    state.npcs.length > 0 || state.locations.length > 0;
  const skillsAndStunts = Object.keys(state.skillCatalog).length > 0;
  const characters = state.pcs.length > 0;

  const missing: string[] = [];
  if (!setting) missing.push("setting");
  if (!scale) missing.push("scale");
  if (!issues) missing.push("issues");
  if (!characters) missing.push("characters");

  return {
    ready: missing.length === 0,
    steps: {
      setting,
      scale,
      issues,
      npcsAndLocations,
      skillsAndStunts,
      characters,
    },
    missing,
  };
}

/** Validates required steps and converts `GameCreationState` into a runnable `SessionState`. */
export function finalizeGameCreation(
  state: GameCreationState,
): Result<SessionState, GameCreationError> {
  const status = getGameCreationStatus(state);
  if (!status.ready) {
    return err({
      code: "GAME_CREATION_INCOMPLETE",
      message: `Game "${state.name}" is missing required steps: ${status.missing.join(", ")}.`,
    });
  }

  return createSession({
    id: state.id,
    name: state.name,
    gameAspects: state.issues.map((issue) => issue.aspect),
    pcs: state.pcs,
    npcs: state.npcs,
  });
}
