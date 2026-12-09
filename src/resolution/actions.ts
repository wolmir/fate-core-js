import { sumRoll, type DiceRoll } from "../core/dice";
import type { LadderRank } from "../core/ladder";
import type { EntityId } from "../entities/aspects";
import type { SkillId } from "../entities/skills";

/** Passive ladder difficulty or an active opposing skill roll. */
export type Opposition =
  | { readonly kind: "passive"; readonly rank: LadderRank }
  | {
      readonly kind: "active";
      readonly actorId: EntityId;
      readonly skillId: SkillId;
      readonly rating: LadderRank;
      readonly roll: DiceRoll;
      readonly modifiers?: number;
    };

export interface ActionRollInput {
  readonly actorId: EntityId;
  readonly skillId: SkillId;
  readonly rating: LadderRank;
  readonly roll: DiceRoll;
  readonly modifiers?: number;
  readonly opposition: Opposition;
}

/** Computes `rating + sumRoll(roll) + modifiers`. */
export function computeRollTotal(
  rating: LadderRank,
  roll: DiceRoll,
  modifiers = 0,
): LadderRank {
  return rating + sumRoll(roll) + modifiers;
}

/** Evaluates either a passive rank or an active opposition's total roll. */
export function computeOppositionTotal(opposition: Opposition): LadderRank {
  if (opposition.kind === "passive") {
    return opposition.rank;
  }
  return computeRollTotal(
    opposition.rating,
    opposition.roll,
    opposition.modifiers ?? 0,
  );
}
