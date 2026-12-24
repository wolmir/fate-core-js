import { err, ok, type DomainError, type Result } from "../core/result";
import type { AspectId } from "../entities/aspects";
import type { FateEntity } from "../entities/entity";
import { setRefresh, type FatePointError } from "../entities/fate-points";
import {
  validateSkillColumns,
  type SkillError,
  type SkillId,
} from "../entities/skills";
import {
  addStunt,
  computeEffectiveRefresh,
  removeStunt,
  type Stunt,
  type StuntError,
  type StuntId,
} from "../entities/stunts";

export type MilestoneKind = "minor" | "significant" | "major";

export type AdvancementError =
  | SkillError
  | StuntError
  | FatePointError
  | DomainError<"ASPECT_NOT_FOUND">
  | DomainError<"CANNOT_RENAME_HIGH_CONCEPT_ON_MINOR">
  | DomainError<"EMPTY_ASPECT_NAME">
  | DomainError<"SKILL_CAP_EXCEEDED">
  | DomainError<"MISSING_FATE_POINT_POOL">;

/** Minor milestone: swaps the ratings of two skills. */
export function swapSkillRanks(
  entity: FateEntity,
  skillA: SkillId,
  skillB: SkillId,
): FateEntity {
  const rankA = entity.skills[skillA] ?? 0;
  const rankB = entity.skills[skillB] ?? 0;

  const nextSkills: Record<SkillId, number> = { ...entity.skills };
  if (rankB === 0) {
    delete nextSkills[skillA];
  } else {
    nextSkills[skillA] = rankB;
  }

  if (rankA === 0) {
    delete nextSkills[skillB];
  } else {
    nextSkills[skillB] = rankA;
  }

  return { ...entity, skills: nextSkills };
}

/** Minor/Major milestone: renames an entity's non-consequence aspect. */
export function renameEntityAspect(
  entity: FateEntity,
  aspectId: AspectId,
  newName: string,
  milestone: MilestoneKind = "minor",
): Result<FateEntity, AdvancementError> {
  const trimmed = newName.trim();
  if (trimmed.length === 0) {
    return err({
      code: "EMPTY_ASPECT_NAME",
      message: "Aspect name cannot be empty.",
    });
  }

  const index = entity.aspects.findIndex((a) => a.id === aspectId);
  if (index === -1) {
    return err({
      code: "ASPECT_NOT_FOUND",
      message: `Aspect "${aspectId}" not found on "${entity.name}".`,
    });
  }

  const target = entity.aspects[index];
  if (!target) {
    return err({
      code: "ASPECT_NOT_FOUND",
      message: `Aspect "${aspectId}" not found on "${entity.name}".`,
    });
  }

  if (target.role === "high-concept" && milestone !== "major") {
    return err({
      code: "CANNOT_RENAME_HIGH_CONCEPT_ON_MINOR",
      message: "High concept can only be renamed on a major milestone.",
    });
  }

  const nextAspects = entity.aspects.map((a, i) =>
    i === index ? { ...a, name: trimmed } : a,
  );
  return ok({ ...entity, aspects: nextAspects });
}

/** Minor milestone: replaces one stunt with another. */
export function swapStunt(
  entity: FateEntity,
  removeId: StuntId,
  newStunt: Stunt,
): Result<FateEntity, AdvancementError> {
  const removed = removeStunt(entity.stunts, removeId);
  if (!removed.ok) return removed;

  const added = addStunt(removed.value, newStunt);
  if (!added.ok) return added;

  return ok({ ...entity, stunts: added.value });
}

/** Significant/Major milestone: adds a stunt, recalculating Refresh (enforcing minimum 1). */
export function purchaseStuntOnMilestone(
  entity: FateEntity,
  newStunt: Stunt,
  baseRefresh?: number,
  freeStunts = 3,
): Result<FateEntity, AdvancementError> {
  if (!entity.fatePoints) {
    return err({
      code: "MISSING_FATE_POINT_POOL",
      message: `Entity "${entity.name}" has no FatePointPool.`,
    });
  }

  const effectiveBaseRefresh =
    baseRefresh ?? entity.fatePoints.baseRefresh ?? entity.fatePoints.refresh;

  const added = addStunt(entity.stunts, newStunt, {
    baseRefresh: effectiveBaseRefresh,
    freeStunts,
  });
  if (!added.ok) return added;

  const newRefresh = computeEffectiveRefresh(
    effectiveBaseRefresh,
    added.value.length,
    freeStunts,
  );
  if (!newRefresh.ok) return newRefresh;

  const updatedPool = setRefresh(entity.fatePoints, newRefresh.value);
  if (!updatedPool.ok) return updatedPool;

  return ok({
    ...entity,
    stunts: added.value,
    fatePoints: {
      ...updatedPool.value.state,
      baseRefresh: effectiveBaseRefresh,
    },
  });
}

export interface AdvanceSkillOptions {
  readonly skillCap?: number;
  readonly milestone?: MilestoneKind;
  readonly enforceColumns?: boolean;
}

/** Significant/Major milestone: raises a skill by +1, optionally validating the skill column rule. */
export function advanceSkillByOne(
  entity: FateEntity,
  skillId: SkillId,
  options: AdvanceSkillOptions = {},
): Result<FateEntity, AdvancementError> {
  const cap = options.skillCap ?? 4;
  const milestone = options.milestone ?? "significant";
  const currentRank = entity.skills[skillId] ?? 0;
  const nextRank = currentRank + 1;

  if (nextRank > cap && milestone !== "major") {
    return err({
      code: "SKILL_CAP_EXCEEDED",
      message: `Advancing "${skillId}" to +${nextRank} exceeds cap (+${cap}); requires a major milestone.`,
    });
  }

  const nextSkills = {
    ...entity.skills,
    [skillId]: nextRank,
  };

  if (options.enforceColumns !== false) {
    const columnCheck = validateSkillColumns(nextSkills, {
      cap: Math.max(cap, nextRank),
      totalPoints: Number.MAX_SAFE_INTEGER,
    });
    if (!columnCheck.ok) return columnCheck;
  }

  return ok({
    ...entity,
    skills: nextSkills,
  });
}

/** Major milestone: increases base Refresh by +1 and tops up current Fate Points. */
export function gainMajorMilestoneRefresh(
  entity: FateEntity,
): Result<FateEntity, AdvancementError> {
  if (!entity.fatePoints) {
    return err({
      code: "MISSING_FATE_POINT_POOL",
      message: `Entity "${entity.name}" has no FatePointPool.`,
    });
  }

  const nextRefresh = entity.fatePoints.refresh + 1;
  const updated = setRefresh(entity.fatePoints, nextRefresh);
  if (!updated.ok) return updated;

  const current = Math.max(entity.fatePoints.current, nextRefresh);
  const nextBaseRefresh =
    entity.fatePoints.baseRefresh !== undefined
      ? entity.fatePoints.baseRefresh + 1
      : undefined;

  return ok({
    ...entity,
    fatePoints: {
      ...updated.value.state,
      current,
      ...(nextBaseRefresh !== undefined ? { baseRefresh: nextBaseRefresh } : {}),
    },
  });
}
