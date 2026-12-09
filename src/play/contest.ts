import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import type { Aspect, EntityId } from "../entities/aspects";

export const DEFAULT_CONTEST_TARGET_VICTORIES = 3;

export interface ContestState {
  readonly id: string;
  readonly sides: Readonly<Record<EntityId, number>>;
  readonly targetVictories: number;
  readonly exchange: number;
  readonly twistAspects: readonly Aspect[];
  readonly winnerId?: EntityId;
}

export interface ContestRollEntry {
  readonly sideId: EntityId;
  readonly total: LadderRank;
  readonly isSucceedWithStyle?: boolean;
}

export type ContestError =
  | DomainError<"INSUFFICIENT_CONTEST_SIDES">
  | DomainError<"INVALID_TARGET_VICTORIES">
  | DomainError<"CONTEST_ALREADY_WON">
  | DomainError<"UNKNOWN_CONTEST_SIDE">;

/** Initializes a Contest (default target: 3 victories). */
export function createContest(input: {
  readonly id: string;
  readonly sideIds: readonly EntityId[];
  readonly targetVictories?: number;
}): Result<ContestState, ContestError> {
  if (input.sideIds.length < 2) {
    return err({
      code: "INSUFFICIENT_CONTEST_SIDES",
      message: "A contest requires at least two sides.",
    });
  }

  const targetVictories = input.targetVictories ?? DEFAULT_CONTEST_TARGET_VICTORIES;
  if (!Number.isInteger(targetVictories) || targetVictories < 1) {
    return err({
      code: "INVALID_TARGET_VICTORIES",
      message: "Target victories must be a positive integer.",
    });
  }

  const sides: Record<EntityId, number> = {};
  for (const id of input.sideIds) {
    sides[id] = 0;
  }

  return ok({
    id: input.id,
    sides,
    targetVictories,
    exchange: 1,
    twistAspects: [],
  });
}

export type ContestExchangeOutcome =
  | { readonly kind: "tie-twist"; readonly tiedSideIds: readonly EntityId[] }
  | {
      readonly kind: "victory";
      readonly winnerSideId: EntityId;
      readonly victoriesAwarded: 1 | 2;
      readonly contestWon: boolean;
    };

/** Resolves one Contest exchange, awarding victories (2 on succeed with style) or flagging a twist on ties. */
export function resolveContestExchange(
  contest: ContestState,
  entries: readonly ContestRollEntry[],
  twistAspect?: Aspect,
): Result<
  { readonly contest: ContestState; readonly outcome: ContestExchangeOutcome },
  ContestError
> {
  if (contest.winnerId !== undefined) {
    return err({
      code: "CONTEST_ALREADY_WON",
      message: `Contest "${contest.id}" has already been won by "${contest.winnerId}".`,
    });
  }

  if (entries.length === 0) {
    return err({
      code: "INSUFFICIENT_CONTEST_SIDES",
      message: "Contest exchange requires roll entries.",
    });
  }

  for (const entry of entries) {
    if (contest.sides[entry.sideId] === undefined) {
      return err({
        code: "UNKNOWN_CONTEST_SIDE",
        message: `Side "${entry.sideId}" is not part of contest "${contest.id}".`,
      });
    }
  }

  let highestTotal = -Infinity;
  for (const entry of entries) {
    if (entry.total > highestTotal) {
      highestTotal = entry.total;
    }
  }

  const topEntries = entries.filter((e) => e.total === highestTotal);
  if (topEntries.length > 1) {
    const nextContest: ContestState = {
      ...contest,
      exchange: contest.exchange + 1,
      twistAspects: twistAspect
        ? [...contest.twistAspects, twistAspect]
        : contest.twistAspects,
    };
    return ok({
      contest: nextContest,
      outcome: {
        kind: "tie-twist",
        tiedSideIds: topEntries.map((e) => e.sideId),
      },
    });
  }

  const winner = topEntries[0];
  if (!winner) {
    return err({
      code: "INSUFFICIENT_CONTEST_SIDES",
      message: "No contest winner could be determined.",
    });
  }

  const victoriesAwarded: 1 | 2 = winner.isSucceedWithStyle ? 2 : 1;
  const newScore = (contest.sides[winner.sideId] ?? 0) + victoriesAwarded;
  const contestWon = newScore >= contest.targetVictories;

  const nextContest: ContestState = {
    ...contest,
    sides: {
      ...contest.sides,
      [winner.sideId]: newScore,
    },
    exchange: contest.exchange + 1,
    ...(contestWon ? { winnerId: winner.sideId } : {}),
  };

  return ok({
    contest: nextContest,
    outcome: {
      kind: "victory",
      winnerSideId: winner.sideId,
      victoriesAwarded,
      contestWon,
    },
  });
}
