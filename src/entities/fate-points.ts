import { err, ok, type DomainError, type Result } from "../core/result";

/** Default starting Refresh for Fate Core PCs (`3`). */
export const DEFAULT_REFRESH = 3;
/** Minimum allowed Refresh (`1`). */
export const MIN_REFRESH = 1;

export type SpendReason = "invoke" | "stunt" | "declare-detail";

/** Character Fate Point pool with Refresh and end-of-scene/end-of-conflict escrow. */
export interface FatePointPool {
  readonly current: number;
  readonly refresh: number;
  readonly baseRefresh?: number;
  readonly pendingEndOfScene: number;
  readonly pendingEndOfConflict?: number;
}

/** GM Fate Point pool (1 per PC at scene start plus carried-over concession points). */
export interface GmFatePool {
  readonly current: number;
  readonly carryOver: number;
}

export type FatePointError =
  | DomainError<"REFRESH_BELOW_MINIMUM">
  | DomainError<"NEGATIVE_FATE_POINTS">
  | DomainError<"INSUFFICIENT_FATE_POINTS">
  | DomainError<"INVALID_COUNT">;

export type FatePointEvent =
  | { readonly type: "FatePointSpent"; readonly reason: SpendReason; readonly remaining: number }
  | { readonly type: "CompelAccepted"; readonly current: number }
  | { readonly type: "CompelRefused"; readonly remaining: number }
  | { readonly type: "HostileInvokeRecorded"; readonly count: number; readonly pendingEndOfScene: number }
  | { readonly type: "ConflictConceded"; readonly awarded: number; readonly current: number; readonly pendingEndOfConflict: number }
  | { readonly type: "ConflictEnded"; readonly awardedFromConcession: number; readonly current: number }
  | { readonly type: "SceneEnded"; readonly awardedFromHostileInvokes: number; readonly current: number }
  | { readonly type: "SessionStarted"; readonly current: number; readonly refresh: number }
  | { readonly type: "ScenarioStarted"; readonly current: number; readonly refresh: number }
  | { readonly type: "RefreshUpdated"; readonly refresh: number }
  | { readonly type: "GmFatePointSpent"; readonly remaining: number }
  | { readonly type: "GmCarryOverRecorded"; readonly amount: number; readonly carryOver: number }
  | { readonly type: "GmConflictConceded"; readonly carryOverAdded: number; readonly carryOver: number }
  | { readonly type: "GmSceneStarted"; readonly current: number; readonly pcCount: number; readonly usedCarryOver: number };

export interface Transition<T> {
  readonly state: T;
  readonly events: readonly FatePointEvent[];
}

export interface CreateFatePointPoolInput {
  readonly refresh?: number;
  readonly baseRefresh?: number;
  readonly current?: number;
  readonly pendingEndOfScene?: number;
  readonly pendingEndOfConflict?: number;
}

export function createFatePointPool(
  input: CreateFatePointPoolInput = {},
): Result<FatePointPool, FatePointError> {
  const refresh = input.refresh ?? DEFAULT_REFRESH;
  if (!Number.isInteger(refresh) || refresh < MIN_REFRESH) {
    return err({
      code: "REFRESH_BELOW_MINIMUM",
      message: `Refresh must be an integer >= ${MIN_REFRESH}.`,
    });
  }

  const baseRefresh = input.baseRefresh ?? refresh;
  if (!Number.isInteger(baseRefresh) || baseRefresh < MIN_REFRESH) {
    return err({
      code: "REFRESH_BELOW_MINIMUM",
      message: `Base refresh must be an integer >= ${MIN_REFRESH}.`,
    });
  }

  const current = input.current ?? refresh;
  if (!Number.isInteger(current) || current < 0) {
    return err({
      code: "NEGATIVE_FATE_POINTS",
      message: "Fate points must be a non-negative integer.",
    });
  }

  const pendingEndOfScene = input.pendingEndOfScene ?? 0;
  if (!Number.isInteger(pendingEndOfScene) || pendingEndOfScene < 0) {
    return err({
      code: "NEGATIVE_FATE_POINTS",
      message: "Pending end-of-scene fate points must be a non-negative integer.",
    });
  }

  const pendingEndOfConflict = input.pendingEndOfConflict ?? 0;
  if (!Number.isInteger(pendingEndOfConflict) || pendingEndOfConflict < 0) {
    return err({
      code: "NEGATIVE_FATE_POINTS",
      message: "Pending end-of-conflict fate points must be a non-negative integer.",
    });
  }

  return ok({
    current,
    refresh,
    baseRefresh,
    pendingEndOfScene,
    pendingEndOfConflict,
  });
}

export function spendFatePoint(
  pool: FatePointPool,
  reason: SpendReason,
): Result<Transition<FatePointPool>, FatePointError> {
  if (pool.current < 1) {
    return err({
      code: "INSUFFICIENT_FATE_POINTS",
      message: "Cannot spend a fate point when pool is at 0.",
    });
  }

  const remaining = pool.current - 1;
  return ok({
    state: { ...pool, current: remaining },
    events: [{ type: "FatePointSpent", reason, remaining }],
  });
}

export function acceptCompel(pool: FatePointPool): Transition<FatePointPool> {
  const current = pool.current + 1;
  return {
    state: { ...pool, current },
    events: [{ type: "CompelAccepted", current }],
  };
}

export function refuseCompel(
  pool: FatePointPool,
): Result<Transition<FatePointPool>, FatePointError> {
  if (pool.current < 1) {
    return err({
      code: "INSUFFICIENT_FATE_POINTS",
      message: "Cannot refuse a compel without a fate point to pay.",
    });
  }

  const remaining = pool.current - 1;
  return ok({
    state: { ...pool, current: remaining },
    events: [{ type: "CompelRefused", remaining }],
  });
}

export function recordHostileInvoke(
  pool: FatePointPool,
  count = 1,
): Result<Transition<FatePointPool>, FatePointError> {
  if (!Number.isInteger(count) || count < 1) {
    return err({
      code: "INVALID_COUNT",
      message: "Hostile invoke count must be a positive integer.",
    });
  }

  const pendingEndOfScene = pool.pendingEndOfScene + count;
  return ok({
    state: { ...pool, pendingEndOfScene },
    events: [{ type: "HostileInvokeRecorded", count, pendingEndOfScene }],
  });
}

export function concedeConflict(
  pool: FatePointPool,
  consequencesTakenInConflict: number,
): Result<Transition<FatePointPool>, FatePointError> {
  if (!Number.isInteger(consequencesTakenInConflict) || consequencesTakenInConflict < 0) {
    return err({
      code: "INVALID_COUNT",
      message: "Consequences taken must be a non-negative integer.",
    });
  }

  const awarded = 1 + consequencesTakenInConflict;
  const pendingEndOfConflict = (pool.pendingEndOfConflict ?? 0) + awarded;
  return ok({
    state: { ...pool, pendingEndOfConflict },
    events: [
      {
        type: "ConflictConceded",
        awarded,
        current: pool.current,
        pendingEndOfConflict,
      },
    ],
  });
}

export function endConflictFatePoints(
  pool: FatePointPool,
): Transition<FatePointPool> {
  const awardedFromConcession = pool.pendingEndOfConflict ?? 0;
  const current = pool.current + awardedFromConcession;
  return {
    state: { ...pool, current, pendingEndOfConflict: 0 },
    events: [{ type: "ConflictEnded", awardedFromConcession, current }],
  };
}

export function endScene(pool: FatePointPool): Transition<FatePointPool> {
  const awardedFromHostileInvokes = pool.pendingEndOfScene;
  const awardedFromConcession = pool.pendingEndOfConflict ?? 0;
  const current =
    pool.current + awardedFromHostileInvokes + awardedFromConcession;
  return {
    state: {
      ...pool,
      current,
      pendingEndOfScene: 0,
      ...(pool.pendingEndOfConflict !== undefined
        ? { pendingEndOfConflict: 0 }
        : {}),
    },
    events: [
      ...(awardedFromConcession > 0
        ? [
            {
              type: "ConflictEnded" as const,
              awardedFromConcession,
              current: pool.current + awardedFromConcession,
            },
          ]
        : []),
      { type: "SceneEnded", awardedFromHostileInvokes, current },
    ],
  };
}

export function startSession(pool: FatePointPool): Transition<FatePointPool> {
  const current = Math.max(pool.current, pool.refresh);
  return {
    state: { ...pool, current },
    events: [{ type: "SessionStarted", current, refresh: pool.refresh }],
  };
}

export function startScenario(pool: FatePointPool): Transition<FatePointPool> {
  const current = pool.refresh;
  return {
    state: { ...pool, current },
    events: [{ type: "ScenarioStarted", current, refresh: pool.refresh }],
  };
}

export function setRefresh(
  pool: FatePointPool,
  refresh: number,
): Result<Transition<FatePointPool>, FatePointError> {
  if (!Number.isInteger(refresh) || refresh < MIN_REFRESH) {
    return err({
      code: "REFRESH_BELOW_MINIMUM",
      message: `Refresh must be an integer >= ${MIN_REFRESH}.`,
    });
  }

  return ok({
    state: { ...pool, refresh },
    events: [{ type: "RefreshUpdated", refresh }],
  });
}

export function createGmFatePool(pcCount: number): Result<GmFatePool, FatePointError> {
  if (!Number.isInteger(pcCount) || pcCount < 0) {
    return err({
      code: "INVALID_COUNT",
      message: "PC count must be a non-negative integer.",
    });
  }

  return ok({ current: pcCount, carryOver: 0 });
}

export function spendGmFatePoint(
  pool: GmFatePool,
): Result<Transition<GmFatePool>, FatePointError> {
  if (pool.current < 1) {
    return err({
      code: "INSUFFICIENT_FATE_POINTS",
      message: "Cannot spend a GM fate point when pool is at 0.",
    });
  }

  const remaining = pool.current - 1;
  return ok({
    state: { ...pool, current: remaining },
    events: [{ type: "GmFatePointSpent", remaining }],
  });
}

export function recordGmCarryOver(
  pool: GmFatePool,
  amount: number,
): Result<Transition<GmFatePool>, FatePointError> {
  if (!Number.isInteger(amount) || amount < 1) {
    return err({
      code: "INVALID_COUNT",
      message: "Carry-over amount must be a positive integer.",
    });
  }

  const carryOver = pool.carryOver + amount;
  return ok({
    state: { ...pool, carryOver },
    events: [{ type: "GmCarryOverRecorded", amount, carryOver }],
  });
}

export interface ConcedeGmConflictInput {
  readonly npcConsequencesTaken: number;
  readonly endsScene: boolean;
}

export function concedeGmConflict(
  pool: GmFatePool,
  input: ConcedeGmConflictInput,
): Result<Transition<GmFatePool>, FatePointError> {
  if (!Number.isInteger(input.npcConsequencesTaken) || input.npcConsequencesTaken < 0) {
    return err({
      code: "INVALID_COUNT",
      message: "NPC consequences taken must be a non-negative integer.",
    });
  }

  const carryOverAdded = input.npcConsequencesTaken + (input.endsScene ? 1 : 0);
  const carryOver = pool.carryOver + carryOverAdded;
  return ok({
    state: { ...pool, carryOver },
    events: [{ type: "GmConflictConceded", carryOverAdded, carryOver }],
  });
}

export function startGmScene(
  pool: GmFatePool,
  pcCount: number,
): Result<Transition<GmFatePool>, FatePointError> {
  if (!Number.isInteger(pcCount) || pcCount < 0) {
    return err({
      code: "INVALID_COUNT",
      message: "PC count must be a non-negative integer.",
    });
  }

  const usedCarryOver = pool.carryOver;
  const current = pcCount + usedCarryOver;
  return ok({
    state: { current, carryOver: 0 },
    events: [{ type: "GmSceneStarted", current, pcCount, usedCarryOver }],
  });
}
