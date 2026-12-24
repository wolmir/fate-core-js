import { err, ok, type DomainError, type Result } from "../core/result";
import type { Aspect, EntityId } from "../entities/aspects";
import type { FateEntity } from "../entities/entity";
import {
  createGmFatePool,
  endScene,
  startGmScene,
  startScenario,
  startSession,
  type FatePointError,
  type FatePointEvent,
  type GmFatePool,
} from "../entities/fate-points";
import type { ChallengeState } from "./challenge";
import { endConflict, type ConflictState } from "./conflict";
import type { ContestState } from "./contest";
import type { Scene } from "./scene";

/** Currently active play structure in a scene. */
export type ActivePlayMode =
  | { readonly kind: "conflict"; readonly state: ConflictState }
  | { readonly kind: "contest"; readonly state: ContestState }
  | { readonly kind: "challenge"; readonly state: ChallengeState };

/** Top-level Fate Core session/campaign state (PCs, NPCs, GM pool, active scene/play). */
export interface SessionState {
  readonly id: string;
  readonly name: string;
  readonly sessionNumber: number;
  readonly sceneNumber: number;
  readonly gameAspects: readonly Aspect[];
  readonly pcs: readonly FateEntity[];
  readonly npcs: readonly FateEntity[];
  readonly gmPool: GmFatePool;
  readonly currentScene?: Scene;
  readonly activePlay?: ActivePlayMode;
}

export type SessionError =
  | FatePointError
  | DomainError<"EMPTY_SESSION_NAME">
  | DomainError<"ENTITY_NOT_FOUND">
  | DomainError<"INVALID_SESSION_JSON">
  | DomainError<"INVALID_SESSION_DATA">;

export interface CreateSessionInput {
  readonly id: string;
  readonly name: string;
  readonly pcs?: readonly FateEntity[];
  readonly npcs?: readonly FateEntity[];
  readonly gameAspects?: readonly Aspect[];
  readonly sessionNumber?: number;
}

/** Creates a new `SessionState` with an initialized GM Fate Point pool (`1` per PC). */
export function createSession(
  input: CreateSessionInput,
): Result<SessionState, SessionError> {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_SESSION_NAME",
      message: "Session name cannot be empty.",
    });
  }

  const pcs = input.pcs ?? [];
  const gmPoolRes = createGmFatePool(pcs.length);
  if (!gmPoolRes.ok) return gmPoolRes;

  return ok({
    id: input.id,
    name: trimmedName,
    sessionNumber: input.sessionNumber ?? 1,
    sceneNumber: 0,
    gameAspects: input.gameAspects ?? [],
    pcs,
    npcs: input.npcs ?? [],
    gmPool: gmPoolRes.value,
  });
}

export interface SessionTransition {
  readonly state: SessionState;
  readonly events: readonly FatePointEvent[];
}

/** Starts a new scene, incrementing `sceneNumber` and refreshing the GM Fate Point pool. */
export function beginScene(
  session: SessionState,
  scene: Scene,
): Result<SessionTransition, SessionError> {
  const gmRes = startGmScene(session.gmPool, session.pcs.length);
  if (!gmRes.ok) return gmRes;

  return ok({
    state: {
      ...session,
      sceneNumber: session.sceneNumber + 1,
      currentScene: scene,
      gmPool: gmRes.value.state,
    },
    events: gmRes.value.events,
  });
}

/** Ends the current scene, clearing ephemeral Boosts, paying out pending hostile-invoke Fate Points, and clearing conflict stress. */
export function finishScene(session: SessionState): SessionTransition {
  const events: FatePointEvent[] = [];

  let nextPcs: readonly FateEntity[] = session.pcs.map((pc) => {
    if (!pc.fatePoints) {
      return pc.boosts.length === 0 ? pc : { ...pc, boosts: [] };
    }
    const ended = endScene(pc.fatePoints);
    events.push(...ended.events);
    return { ...pc, fatePoints: ended.state, boosts: [] };
  });

  let nextNpcs: readonly FateEntity[] = session.npcs.map((npc) =>
    npc.boosts.length === 0 ? npc : { ...npc, boosts: [] },
  );
  if (session.activePlay?.kind === "conflict") {
    nextPcs = endConflict(nextPcs);
    nextNpcs = endConflict(nextNpcs);
  }

  const { currentScene: _scene, activePlay: _play, ...rest } = session;
  return {
    state: {
      ...rest,
      pcs: nextPcs,
      npcs: nextNpcs,
    },
    events,
  };
}

/** Advances to the next session, refreshing PC Fate Points up to at least their Refresh. */
export function advanceToNextSession(
  session: SessionState,
): SessionTransition {
  const events: FatePointEvent[] = [];

  const nextPcs = session.pcs.map((pc) => {
    if (!pc.fatePoints) return pc;
    const started = startSession(pc.fatePoints);
    events.push(...started.events);
    return { ...pc, fatePoints: started.state };
  });

  const { currentScene: _scene, activePlay: _play, ...rest } = session;
  return {
    state: {
      ...rest,
      sessionNumber: session.sessionNumber + 1,
      sceneNumber: 0,
      pcs: nextPcs,
    },
    events,
  };
}

/** Starts a new scenario/arc, resetting PC Fate Points to their exact Refresh. */
export function startNewScenario(session: SessionState): SessionTransition {
  const events: FatePointEvent[] = [];

  const nextPcs = session.pcs.map((pc) => {
    if (!pc.fatePoints) return pc;
    const started = startScenario(pc.fatePoints);
    events.push(...started.events);
    return { ...pc, fatePoints: started.state };
  });

  const { currentScene: _scene, activePlay: _play, ...rest } = session;
  return {
    state: {
      ...rest,
      sceneNumber: 0,
      pcs: nextPcs,
    },
    events,
  };
}

export function getSessionEntity(
  session: SessionState,
  entityId: EntityId,
): FateEntity | undefined {
  return (
    session.pcs.find((e) => e.id === entityId) ??
    session.npcs.find((e) => e.id === entityId)
  );
}

export function updateSessionEntity(
  session: SessionState,
  updated: FateEntity,
): Result<SessionState, SessionError> {
  const pcIndex = session.pcs.findIndex((e) => e.id === updated.id);
  if (pcIndex !== -1) {
    const nextPcs = session.pcs.map((e, i) => (i === pcIndex ? updated : e));
    return ok({ ...session, pcs: nextPcs });
  }

  const npcIndex = session.npcs.findIndex((e) => e.id === updated.id);
  if (npcIndex !== -1) {
    const nextNpcs = session.npcs.map((e, i) => (i === npcIndex ? updated : e));
    return ok({ ...session, npcs: nextNpcs });
  }

  return err({
    code: "ENTITY_NOT_FOUND",
    message: `Entity "${updated.id}" not found in session "${session.name}".`,
  });
}

export function setActivePlay(
  session: SessionState,
  activePlay?: ActivePlayMode,
): SessionState {
  const leavingConflict =
    session.activePlay?.kind === "conflict" && activePlay?.kind !== "conflict";
  const pcs = leavingConflict ? endConflict(session.pcs) : session.pcs;
  const npcs = leavingConflict ? endConflict(session.npcs) : session.npcs;

  if (activePlay === undefined) {
    const { activePlay: _removed, ...rest } = session;
    return { ...rest, pcs, npcs };
  }
  return { ...session, pcs, npcs, activePlay };
}

/** Serializes a `SessionState` to JSON. */
export function serializeSession(session: SessionState): string {
  return JSON.stringify(session);
}

/** Parses and validates a serialized `SessionState` JSON string. */
export function deserializeSession(
  raw: string,
): Result<SessionState, SessionError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return err({
      code: "INVALID_SESSION_JSON",
      message: "Failed to parse session JSON.",
    });
  }

  if (typeof parsed !== "object" || parsed === null) {
    return err({
      code: "INVALID_SESSION_DATA",
      message: "Session JSON must be an object.",
    });
  }

  const candidate = parsed as Record<string, unknown>;
  const gmPool = candidate.gmPool as Record<string, unknown> | undefined;

  if (
    typeof candidate.id !== "string" ||
    typeof candidate.name !== "string" ||
    typeof candidate.sessionNumber !== "number" ||
    typeof candidate.sceneNumber !== "number" ||
    !Array.isArray(candidate.gameAspects) ||
    !Array.isArray(candidate.pcs) ||
    !Array.isArray(candidate.npcs) ||
    typeof gmPool !== "object" ||
    gmPool === null ||
    typeof gmPool.current !== "number" ||
    typeof gmPool.carryOver !== "number"
  ) {
    return err({
      code: "INVALID_SESSION_DATA",
      message: "Session JSON is missing required SessionState fields.",
    });
  }

  return ok(parsed as SessionState);
}
