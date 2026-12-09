import { err, ok, type DomainError, type Result } from "../core/result";

/** Identifier for any Bronze Rule entity (PC, NPC, Zone, Scene, Extra). */
export type EntityId = string;
/** Identifier for an `Aspect`. */
export type AspectId = string;
/** Identifier for a `Boost`. */
export type BoostId = string;

/** Fate Core aspect scope: game-wide, character, scene/situation, or consequence. */
export type AspectKind = "game" | "character" | "situation" | "consequence";

/** Role of a character aspect on a Fate Core character sheet. */
export type CharacterAspectRole =
  | "high-concept"
  | "trouble"
  | "phase-trio"
  | "other";

/** Persistent narrative truth that can be invoked or compelled. */
export interface Aspect {
  readonly id: AspectId;
  readonly name: string;
  readonly kind: AspectKind;
  readonly freeInvokes: number;
  readonly attachedTo?: EntityId;
  readonly role?: CharacterAspectRole;
}

/** Transient single-use aspect (one free invoke, vanishes after use or scene end). */
export interface Boost {
  readonly id: BoostId;
  readonly name?: string;
  readonly ownerId?: EntityId;
  readonly attachedTo?: EntityId;
}

export type AspectError =
  | DomainError<"EMPTY_ASPECT_NAME">
  | DomainError<"INVALID_FREE_INVOKE_COUNT">
  | DomainError<"NO_FREE_INVOKES_REMAINING">;

export interface CreateAspectInput {
  readonly id: AspectId;
  readonly name: string;
  readonly kind: AspectKind;
  readonly freeInvokes?: number;
  readonly attachedTo?: EntityId;
  readonly role?: CharacterAspectRole;
}

/** Creates a validated `Aspect` with trimmed name and non-negative `freeInvokes`. */
export function createAspect(
  input: CreateAspectInput,
): Result<Aspect, AspectError> {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_ASPECT_NAME",
      message: "Aspect name cannot be empty.",
    });
  }

  const freeInvokes = input.freeInvokes ?? 0;
  if (!Number.isInteger(freeInvokes) || freeInvokes < 0) {
    return err({
      code: "INVALID_FREE_INVOKE_COUNT",
      message: "Free invokes must be a non-negative integer.",
    });
  }

  return ok({
    id: input.id,
    name: trimmedName,
    kind: input.kind,
    freeInvokes,
    ...(input.attachedTo !== undefined ? { attachedTo: input.attachedTo } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
  });
}

export function addFreeInvokes(
  aspect: Aspect,
  count: number,
): Result<Aspect, AspectError> {
  if (!Number.isInteger(count) || count < 1) {
    return err({
      code: "INVALID_FREE_INVOKE_COUNT",
      message: "Added free invokes must be a positive integer.",
    });
  }

  return ok({
    ...aspect,
    freeInvokes: aspect.freeInvokes + count,
  });
}

export function consumeFreeInvoke(aspect: Aspect): Result<Aspect, AspectError> {
  if (aspect.freeInvokes < 1) {
    return err({
      code: "NO_FREE_INVOKES_REMAINING",
      message: `Aspect "${aspect.name}" has no free invokes remaining.`,
    });
  }

  return ok({
    ...aspect,
    freeInvokes: aspect.freeInvokes - 1,
  });
}

export interface CreateBoostInput {
  readonly id: BoostId;
  readonly name?: string;
  readonly ownerId?: EntityId;
  readonly attachedTo?: EntityId;
}

export function createBoost(input: CreateBoostInput): Boost {
  const trimmedName = input.name?.trim();
  return {
    id: input.id,
    ...(trimmedName ? { name: trimmedName } : {}),
    ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
    ...(input.attachedTo !== undefined ? { attachedTo: input.attachedTo } : {}),
  };
}

export interface PromoteBoostInput {
  readonly id: AspectId;
  readonly name?: string;
  readonly freeInvokesFromAction: number;
  readonly attachedTo?: EntityId;
}

export function promoteBoostToAspect(
  boost: Boost,
  input: PromoteBoostInput,
): Result<Aspect, AspectError> {
  if (
    !Number.isInteger(input.freeInvokesFromAction) ||
    input.freeInvokesFromAction < 0
  ) {
    return err({
      code: "INVALID_FREE_INVOKE_COUNT",
      message: "Free invokes from action must be a non-negative integer.",
    });
  }

  const resolvedName = input.name ?? boost.name ?? "";
  return createAspect({
    id: input.id,
    name: resolvedName,
    kind: "situation",
    freeInvokes: input.freeInvokesFromAction + 1,
    attachedTo: input.attachedTo ?? boost.attachedTo,
  });
}
