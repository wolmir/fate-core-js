import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import type { EntityId } from "../entities/aspects";
import type { FateEntity } from "../entities/entity";
import {
  getSkillRating,
  type SkillCatalog,
  type SkillError,
  type SkillId,
} from "../entities/skills";

export type TeamworkError =
  | SkillError
  | DomainError<"NO_TEAMWORK_PARTICIPANTS">;

export interface CombinedSkillsResult {
  readonly skillId: SkillId;
  readonly leadEntityId: EntityId;
  readonly baseRating: LadderRank;
  readonly teamworkBonus: number;
  readonly effectiveRating: LadderRank;
  readonly helperIds: readonly EntityId[];
}

/** Combines skills for teamwork: highest-rated participant leads, each Average (`+1`) or better helper adds `+1`. */
export function combineSkills(
  participants: readonly FateEntity[],
  skillId: SkillId,
  catalog?: SkillCatalog,
): Result<CombinedSkillsResult, TeamworkError> {
  if (participants.length === 0) {
    return err({
      code: "NO_TEAMWORK_PARTICIPANTS",
      message: "At least one participant is required to combine skills.",
    });
  }

  const rated: { readonly id: EntityId; readonly rating: LadderRank }[] = [];
  for (const participant of participants) {
    const ratingResult = getSkillRating(participant.skills, skillId, catalog);
    if (!ratingResult.ok) return ratingResult;
    rated.push({ id: participant.id, rating: ratingResult.value });
  }

  let lead = rated[0];
  if (!lead) {
    return err({
      code: "NO_TEAMWORK_PARTICIPANTS",
      message: "At least one participant is required to combine skills.",
    });
  }

  for (let i = 1; i < rated.length; i += 1) {
    const candidate = rated[i];
    if (candidate && candidate.rating > lead.rating) {
      lead = candidate;
    }
  }

  const helperIds: EntityId[] = [];
  for (const entry of rated) {
    if (entry.id !== lead.id && entry.rating >= 1) {
      helperIds.push(entry.id);
    }
  }

  const teamworkBonus = helperIds.length;
  return ok({
    skillId,
    leadEntityId: lead.id,
    baseRating: lead.rating,
    teamworkBonus,
    effectiveRating: lead.rating + teamworkBonus,
    helperIds,
  });
}
