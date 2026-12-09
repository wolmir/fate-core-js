import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";

/** The four core Fate actions. */
export type ActionType = "overcome" | "create-advantage" | "attack" | "defend";

export type SkillId = string;

export interface SkillStressBonus {
  readonly trackId: string;
}

/** Definition of a skill, its allowed actions, and optional stress-track bonus. */
export interface SkillDefinition {
  readonly id: SkillId;
  readonly name: string;
  readonly allowedActions: readonly ActionType[];
  readonly usableUntrained: boolean;
  readonly stressBonus?: SkillStressBonus;
}

export type SkillCatalog = Readonly<Record<SkillId, SkillDefinition>>;
export type SkillRatings = Readonly<Record<SkillId, LadderRank>>;

export type SkillPyramid = Readonly<Record<number, number>>;

export type SkillError =
  | DomainError<"SKILL_UNAVAILABLE_UNTRAINED">
  | DomainError<"INVALID_SKILL_RATING">
  | DomainError<"INVALID_SKILL_PYRAMID">
  | DomainError<"INVALID_SKILL_COLUMNS">;

/** Returns a skill's rating, defaulting untrained skills to Mediocre (`+0`) unless disallowed by `catalog`. */
export function getSkillRating(
  ratings: SkillRatings,
  skillId: SkillId,
  catalog?: SkillCatalog,
): Result<LadderRank, SkillError> {
  const rating = ratings[skillId];
  if (rating !== undefined) {
    return ok(rating);
  }

  const definition = catalog?.[skillId];
  if (definition && !definition.usableUntrained) {
    return err({
      code: "SKILL_UNAVAILABLE_UNTRAINED",
      message: `Skill "${definition.name}" cannot be used untrained.`,
    });
  }

  return ok(0);
}

/** Returns whether `skill` permits `action` by default (without a stunt override). */
export function canUseSkillForAction(
  skill: SkillDefinition,
  action: ActionType,
): boolean {
  return skill.allowedActions.includes(action);
}

/** Standard Fate Core starting skill pyramid (one +4, two +3, three +2, four +1). */
export const DEFAULT_PYRAMID: SkillPyramid = {
  4: 1,
  3: 2,
  2: 3,
  1: 4,
};

export function validateSkillPyramid(
  ratings: SkillRatings,
  pyramid: SkillPyramid = DEFAULT_PYRAMID,
): Result<SkillRatings, SkillError> {
  const actualCounts: Record<number, number> = {};

  for (const [skillId, rank] of Object.entries(ratings)) {
    if (!Number.isInteger(rank) || rank < 0) {
      return err({
        code: "INVALID_SKILL_RATING",
        message: `Skill "${skillId}" has invalid rating ${rank}.`,
      });
    }
    if (rank === 0) continue;
    actualCounts[rank] = (actualCounts[rank] ?? 0) + 1;
  }

  for (const [rankStr, expectedCount] of Object.entries(pyramid)) {
    const rank = Number(rankStr);
    const actual = actualCounts[rank] ?? 0;
    if (actual !== expectedCount) {
      return err({
        code: "INVALID_SKILL_PYRAMID",
        message: `Expected ${expectedCount} skill(s) at +${rank}, found ${actual}.`,
      });
    }
  }

  for (const [rankStr, actual] of Object.entries(actualCounts)) {
    const rank = Number(rankStr);
    if (actual > 0 && pyramid[rank] === undefined) {
      return err({
        code: "INVALID_SKILL_PYRAMID",
        message: `Skill rating +${rank} is not allowed in this pyramid.`,
      });
    }
  }

  return ok(ratings);
}

export interface ValidateSkillColumnsOptions {
  readonly totalPoints?: number;
  readonly cap?: number;
}

export function validateSkillColumns(
  ratings: SkillRatings,
  options: ValidateSkillColumnsOptions = {},
): Result<SkillRatings, SkillError> {
  const totalPoints = options.totalPoints ?? 20;
  const cap = options.cap ?? 4;

  const counts: Record<number, number> = {};
  let sum = 0;

  for (const [skillId, rank] of Object.entries(ratings)) {
    if (!Number.isInteger(rank) || rank < 0) {
      return err({
        code: "INVALID_SKILL_RATING",
        message: `Skill "${skillId}" has invalid rating ${rank}.`,
      });
    }
    if (rank === 0) continue;
    if (rank > cap) {
      return err({
        code: "INVALID_SKILL_COLUMNS",
        message: `Skill "${skillId}" (+${rank}) exceeds cap (+${cap}).`,
      });
    }
    counts[rank] = (counts[rank] ?? 0) + 1;
    sum += rank;
  }

  if (sum > totalPoints) {
    return err({
      code: "INVALID_SKILL_COLUMNS",
      message: `Total skill points (${sum}) exceed budget (${totalPoints}).`,
    });
  }

  for (let rank = 2; rank <= cap; rank += 1) {
    const atRank = counts[rank] ?? 0;
    const belowRank = counts[rank - 1] ?? 0;
    if (atRank > belowRank) {
      return err({
        code: "INVALID_SKILL_COLUMNS",
        message: `Skill column rule violated: ${atRank} skill(s) at +${rank} exceeds ${belowRank} at +${rank - 1}.`,
      });
    }
  }

  return ok(ratings);
}
