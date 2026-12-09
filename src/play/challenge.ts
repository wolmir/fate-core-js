import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import type { Boost } from "../entities/aspects";
import type { SkillId } from "../entities/skills";
import type { OvercomeResolution } from "../resolution/resolve";

export type ChallengeGoalState =
  | { readonly status: "pending" }
  | { readonly status: "resolved"; readonly resolution: OvercomeResolution };

export interface ChallengeGoal {
  readonly id: string;
  readonly description: string;
  readonly skillId: SkillId;
  readonly oppositionRank: LadderRank;
  readonly state: ChallengeGoalState;
}

export interface ChallengeState {
  readonly id: string;
  readonly name: string;
  readonly goals: readonly ChallengeGoal[];
  readonly availableBoosts: readonly Boost[];
}

export type ChallengeError =
  | DomainError<"NO_CHALLENGE_GOALS">
  | DomainError<"GOAL_NOT_FOUND">
  | DomainError<"GOAL_ALREADY_RESOLVED">;

/** Initializes a multi-skill Challenge with linked Overcome goals. */
export function createChallenge(input: {
  readonly id: string;
  readonly name: string;
  readonly goals: readonly {
    readonly id: string;
    readonly description: string;
    readonly skillId: SkillId;
    readonly oppositionRank: LadderRank;
  }[];
}): Result<ChallengeState, ChallengeError> {
  if (input.goals.length === 0) {
    return err({
      code: "NO_CHALLENGE_GOALS",
      message: "A challenge requires at least one goal.",
    });
  }

  return ok({
    id: input.id,
    name: input.name,
    goals: input.goals.map((g) => ({
      ...g,
      state: { status: "pending" },
    })),
    availableBoosts: [],
  });
}

/** Records the Overcome outcome for a single Challenge goal. */
export function resolveChallengeGoal(
  challenge: ChallengeState,
  goalId: string,
  resolution: OvercomeResolution,
): Result<ChallengeState, ChallengeError> {
  const index = challenge.goals.findIndex((g) => g.id === goalId);
  if (index === -1) {
    return err({
      code: "GOAL_NOT_FOUND",
      message: `Goal "${goalId}" not found in challenge "${challenge.name}".`,
    });
  }

  const goal = challenge.goals[index];
  if (!goal || goal.state.status === "resolved") {
    return err({
      code: "GOAL_ALREADY_RESOLVED",
      message: `Goal "${goalId}" is already resolved.`,
    });
  }

  const nextGoals = challenge.goals.map((g, i) =>
    i === index ? { ...g, state: { status: "resolved" as const, resolution } } : g,
  );

  const nextBoosts =
    resolution.result === "succeed-with-boost"
      ? [...challenge.availableBoosts, resolution.boost]
      : challenge.availableBoosts;

  return ok({
    ...challenge,
    goals: nextGoals,
    availableBoosts: nextBoosts,
  });
}

/** Returns true once all goals in the Challenge have been resolved. */
export function isChallengeComplete(challenge: ChallengeState): boolean {
  return challenge.goals.every((g) => g.state.status === "resolved");
}
