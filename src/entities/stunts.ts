import { err, ok, type DomainError, type Result } from "../core/result";
import { MIN_REFRESH } from "./fate-points";
import type { ActionType, SkillId } from "./skills";

export type StuntId = string;

/** Number of free stunts before Refresh cost applies (`3`). */
export const DEFAULT_FREE_STUNTS = 3;

/** Mechanical effect of a stunt: situational `+2` bonus, skill swap, or rule exception. */
export type StuntEffect =
  | {
      readonly kind: "bonus";
      readonly action: ActionType;
      readonly bonus: number;
      readonly condition: string;
    }
  | {
      readonly kind: "skill-swap";
      readonly action: ActionType;
      readonly replacesSkillId: SkillId;
      readonly condition: string;
    }
  | {
      readonly kind: "rule-exception";
      readonly summary: string;
      readonly costsFatePoint?: boolean;
      readonly usesPerSession?: number;
    };

/** Character stunt tied to a skill. */
export interface Stunt {
  readonly id: StuntId;
  readonly name: string;
  readonly skillId: SkillId;
  readonly description: string;
  readonly effect: StuntEffect;
}

export type StuntError =
  | DomainError<"EMPTY_STUNT_NAME">
  | DomainError<"DUPLICATE_STUNT_ID">
  | DomainError<"STUNT_NOT_FOUND">
  | DomainError<"INVALID_STUNT_COUNT">
  | DomainError<"REFRESH_BELOW_MINIMUM">;

/** Validates and normalizes a `Stunt` definition. */
export function createStunt(stunt: Stunt): Result<Stunt, StuntError> {
  const trimmedName = stunt.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_STUNT_NAME",
      message: "Stunt name cannot be empty.",
    });
  }

  return ok({
    ...stunt,
    name: trimmedName,
  });
}

/** Computes Refresh cost for `stuntCount` stunts (first `freeStunts` are free). */
export function calculateStuntRefreshCost(
  stuntCount: number,
  freeStunts = DEFAULT_FREE_STUNTS,
): Result<number, StuntError> {
  if (!Number.isInteger(stuntCount) || stuntCount < 0) {
    return err({
      code: "INVALID_STUNT_COUNT",
      message: "Stunt count must be a non-negative integer.",
    });
  }
  if (!Number.isInteger(freeStunts) || freeStunts < 0) {
    return err({
      code: "INVALID_STUNT_COUNT",
      message: "Free stunt count must be a non-negative integer.",
    });
  }

  return ok(Math.max(0, stuntCount - freeStunts));
}

/** Computes effective Refresh after stunt costs, enforcing `MIN_REFRESH` (`1`). */
export function computeEffectiveRefresh(
  baseRefresh: number,
  stuntCount: number,
  freeStunts = DEFAULT_FREE_STUNTS,
): Result<number, StuntError> {
  if (!Number.isInteger(baseRefresh) || baseRefresh < MIN_REFRESH) {
    return err({
      code: "REFRESH_BELOW_MINIMUM",
      message: `Base refresh must be an integer >= ${MIN_REFRESH}.`,
    });
  }

  const costResult = calculateStuntRefreshCost(stuntCount, freeStunts);
  if (!costResult.ok) return costResult;

  const effective = baseRefresh - costResult.value;
  if (effective < MIN_REFRESH) {
    return err({
      code: "REFRESH_BELOW_MINIMUM",
      message: `Taking ${stuntCount} stunt(s) drops refresh to ${effective}, below minimum (${MIN_REFRESH}).`,
    });
  }

  return ok(effective);
}

export interface AddStuntOptions {
  readonly baseRefresh?: number;
  readonly freeStunts?: number;
}

export function addStunt(
  stunts: readonly Stunt[],
  stunt: Stunt,
  options: AddStuntOptions = {},
): Result<readonly Stunt[], StuntError> {
  if (stunts.some((existing) => existing.id === stunt.id)) {
    return err({
      code: "DUPLICATE_STUNT_ID",
      message: `Stunt "${stunt.id}" already exists.`,
    });
  }

  const next = [...stunts, stunt];
  if (options.baseRefresh !== undefined) {
    const refreshCheck = computeEffectiveRefresh(
      options.baseRefresh,
      next.length,
      options.freeStunts,
    );
    if (!refreshCheck.ok) return refreshCheck;
  }

  return ok(next);
}

export function removeStunt(
  stunts: readonly Stunt[],
  stuntId: StuntId,
): Result<readonly Stunt[], StuntError> {
  const index = stunts.findIndex((s) => s.id === stuntId);
  if (index === -1) {
    return err({
      code: "STUNT_NOT_FOUND",
      message: `Stunt "${stuntId}" not found.`,
    });
  }

  return ok([...stunts.slice(0, index), ...stunts.slice(index + 1)]);
}
