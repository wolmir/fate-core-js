import { roll4dF, type DiceRoll, type Rng } from "../core/dice";
import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import {
  consumeFreeInvoke,
  type Aspect,
  type AspectError,
  type AspectId,
  type BoostId,
} from "../entities/aspects";
import {
  consumeEntityBoost,
  type FateEntity,
  type FateEntityError,
} from "../entities/entity";
import {
  spendFatePoint,
  type FatePointError,
  type FatePointEvent,
  type FatePointPool,
} from "../entities/fate-points";
import {
  getSkillRating,
  type ActionType,
  type SkillCatalog,
  type SkillError,
  type SkillId,
} from "../entities/skills";
import type { StuntId } from "../entities/stunts";
import type { Opposition } from "./actions";
import {
  resolveAttack,
  resolveCreateAdvantage,
  resolveDefend,
  resolveOvercome,
  type AttackInput,
  type AttackResolution,
  type CreateAdvantageInput,
  type CreateAdvantageResolution,
  type DefendInput,
  type DefendResolution,
  type OvercomeInput,
  type OvercomeResolution,
  type ResolutionError,
  type ResolveActionOptions,
} from "./resolve";

/** Standard bonus granted by invoking an aspect or consuming a Boost (`+2`). */
export const INVOKE_BONUS = 2;

export type InvokeChoice =
  | {
      readonly kind: "free-invoke";
      readonly aspectId: AspectId;
      readonly effect?: "bonus" | "reroll";
      readonly reroll?: DiceRoll;
    }
  | {
      readonly kind: "fate-point";
      readonly aspectId: AspectId;
      readonly effect?: "bonus" | "reroll";
      readonly reroll?: DiceRoll;
    }
  | {
      readonly kind: "boost";
      readonly boostId: BoostId;
      readonly effect?: "bonus" | "reroll";
      readonly reroll?: DiceRoll;
    };

export type InvokeError =
  | AspectError
  | FatePointError
  | FateEntityError
  | SkillError
  | ResolutionError
  | DomainError<"STUNT_NOT_APPLICABLE">
  | DomainError<"DUPLICATE_PAID_INVOKE">
  | DomainError<"MISSING_FATE_POINT_POOL">
  | DomainError<"MISSING_ENTITY_FOR_BOOST">;

export interface ResolvedSkillForAction {
  readonly skillId: SkillId;
  readonly rating: LadderRank;
  readonly usedStuntOverride: boolean;
}

/** Resolves the effective skill and rating for an action, applying an optional skill-swap stunt. */
export function resolveSkillForAction(
  entity: FateEntity,
  requestedSkillId: SkillId,
  action: ActionType,
  skillSwapStuntId?: StuntId,
  catalog?: SkillCatalog,
): Result<ResolvedSkillForAction, InvokeError> {
  if (skillSwapStuntId !== undefined) {
    const stunt = entity.stunts.find((s) => s.id === skillSwapStuntId);
    if (
      !stunt ||
      stunt.effect.kind !== "skill-swap" ||
      stunt.effect.action !== action ||
      stunt.effect.replacesSkillId !== requestedSkillId
    ) {
      return err({
        code: "STUNT_NOT_APPLICABLE",
        message: `Stunt "${skillSwapStuntId}" cannot replace "${requestedSkillId}" for "${action}".`,
      });
    }

    const rating = getSkillRating(entity.skills, stunt.skillId, catalog);
    if (!rating.ok) return rating;

    return ok({
      skillId: stunt.skillId,
      rating: rating.value,
      usedStuntOverride: true,
    });
  }

  const rating = getSkillRating(entity.skills, requestedSkillId, catalog);
  if (!rating.ok) return rating;

  return ok({
    skillId: requestedSkillId,
    rating: rating.value,
    usedStuntOverride: false,
  });
}

/** Sums applicable `+2` stunt bonuses for `skillId` and `action`, failing if any stunt does not match. */
export function getStuntBonus(
  entity: FateEntity,
  skillId: SkillId,
  action: ActionType,
  activeStuntIds: readonly StuntId[],
): Result<number, InvokeError> {
  let total = 0;
  for (const stuntId of activeStuntIds) {
    const stunt = entity.stunts.find((s) => s.id === stuntId);
    if (
      !stunt ||
      stunt.effect.kind !== "bonus" ||
      stunt.skillId !== skillId ||
      stunt.effect.action !== action
    ) {
      return err({
        code: "STUNT_NOT_APPLICABLE",
        message: `Stunt "${stuntId}" does not grant a bonus to "${skillId}" on "${action}".`,
      });
    }
    total += stunt.effect.bonus;
  }
  return ok(total);
}

export interface ApplyInvokesInput {
  readonly pool?: FatePointPool;
  readonly aspects?: readonly Aspect[];
  readonly entity?: FateEntity;
  readonly invokes: readonly InvokeChoice[];
  readonly roll?: DiceRoll;
  readonly rng?: Rng;
}

export interface ApplyInvokesResult {
  readonly totalBonus: number;
  readonly aspects: readonly Aspect[];
  readonly pool?: FatePointPool;
  readonly entity?: FateEntity;
  readonly events: readonly FatePointEvent[];
  readonly roll?: DiceRoll;
  readonly rerollCount?: number;
}

/** Applies free invokes, Fate Point invokes (enforcing one paid invoke per aspect), and Boosts, supporting `+2` bonuses or `4dF` rerolls. */
export function applyInvokes(
  input: ApplyInvokesInput,
): Result<ApplyInvokesResult, InvokeError> {
  let nextPool = input.pool;
  const nextAspects = [...(input.aspects ?? [])];
  let nextEntity = input.entity;
  let nextRoll = input.roll;
  let rerollCount = 0;
  const events: FatePointEvent[] = [];
  const paidAspectIds = new Set<AspectId>();
  let totalBonus = 0;

  for (const invoke of input.invokes) {
    switch (invoke.kind) {
      case "free-invoke": {
        const index = nextAspects.findIndex((a) => a.id === invoke.aspectId);
        const target = nextAspects[index];
        if (index === -1 || !target) {
          return err({
            code: "ASPECT_NOT_FOUND",
            message: `Aspect "${invoke.aspectId}" not found for free invoke.`,
          });
        }
        const consumed = consumeFreeInvoke(target);
        if (!consumed.ok) return consumed;
        nextAspects[index] = consumed.value;
        break;
      }

      case "fate-point": {
        if (paidAspectIds.has(invoke.aspectId)) {
          return err({
            code: "DUPLICATE_PAID_INVOKE",
            message: `Aspect "${invoke.aspectId}" cannot be invoked more than once with Fate Points on the same roll.`,
          });
        }
        const exists = nextAspects.some((a) => a.id === invoke.aspectId);
        if (!exists) {
          return err({
            code: "ASPECT_NOT_FOUND",
            message: `Aspect "${invoke.aspectId}" not found for Fate Point invoke.`,
          });
        }
        if (!nextPool) {
          return err({
            code: "MISSING_FATE_POINT_POOL",
            message: "A FatePointPool is required to pay for a Fate Point invoke.",
          });
        }
        const spent = spendFatePoint(nextPool, "invoke");
        if (!spent.ok) return spent;
        nextPool = spent.value.state;
        events.push(...spent.value.events);
        paidAspectIds.add(invoke.aspectId);
        break;
      }

      case "boost": {
        if (!nextEntity) {
          return err({
            code: "MISSING_ENTITY_FOR_BOOST",
            message: "An entity is required to consume a Boost.",
          });
        }
        const consumed = consumeEntityBoost(nextEntity, invoke.boostId);
        if (!consumed.ok) return consumed;
        nextEntity = consumed.value.entity;
        break;
      }
    }

    if (invoke.effect === "reroll") {
      nextRoll = invoke.reroll ?? roll4dF(input.rng);
      rerollCount += 1;
    } else {
      totalBonus += INVOKE_BONUS;
    }
  }

  return ok({
    totalBonus,
    aspects: nextAspects,
    ...(nextPool !== undefined ? { pool: nextPool } : {}),
    ...(nextEntity !== undefined ? { entity: nextEntity } : {}),
    events,
    ...(nextRoll !== undefined ? { roll: nextRoll } : {}),
    ...(rerollCount > 0 ? { rerollCount } : {}),
  });
}

interface ResolveWithEntityBase {
  readonly entity: FateEntity;
  readonly pool?: FatePointPool;
  readonly aspects?: readonly Aspect[];
  readonly skillId: SkillId;
  readonly roll: DiceRoll;
  readonly opposition: Opposition;
  readonly modifiers?: number;
  readonly skillSwapStuntId?: StuntId;
  readonly activeStuntIds?: readonly StuntId[];
  readonly invokes?: readonly InvokeChoice[];
}

export type ResolveWithEntityInput =
  | (ResolveWithEntityBase & {
      readonly action: "overcome";
      readonly boostId?: BoostId;
      readonly boostName?: string;
    })
  | (ResolveWithEntityBase & {
      readonly action: "create-advantage";
      readonly mode: CreateAdvantageInput["mode"];
      readonly aspectId: AspectId;
      readonly aspectName?: string;
      readonly attachedTo?: string;
      readonly boostId?: BoostId;
      readonly boostName?: string;
      readonly createAspectForOpponentOnFail?: boolean;
    })
  | (ResolveWithEntityBase & {
      readonly action: "attack";
      readonly tradeShiftForBoost?: boolean;
      readonly boostId?: BoostId;
      readonly boostName?: string;
    })
  | (ResolveWithEntityBase & {
      readonly action: "defend";
      readonly boostId?: BoostId;
      readonly boostName?: string;
    });

export interface ResolveWithEntityOutput<TResolution> {
  readonly resolution: TResolution;
  readonly entity: FateEntity;
  readonly pool?: FatePointPool;
  readonly aspects: readonly Aspect[];
  readonly events: readonly FatePointEvent[];
  readonly stuntBonus: number;
  readonly invokeBonus: number;
}

/** End-to-end action resolution for a `FateEntity` with stunts, invokes, and Boost consumption. */
export function resolveWithEntity(
  input: ResolveWithEntityBase & {
    readonly action: "overcome";
    readonly boostId?: BoostId;
    readonly boostName?: string;
  },
  options?: ResolveActionOptions,
): Result<ResolveWithEntityOutput<OvercomeResolution>, InvokeError>;
export function resolveWithEntity(
  input: ResolveWithEntityBase & {
    readonly action: "create-advantage";
    readonly mode: "new-aspect";
    readonly aspectId: AspectId;
    readonly aspectName: string;
    readonly attachedTo?: string;
    readonly boostId?: BoostId;
    readonly boostName?: string;
    readonly createAspectForOpponentOnFail?: boolean;
  },
  options?: ResolveActionOptions,
): Result<ResolveWithEntityOutput<CreateAdvantageResolution>, InvokeError>;
export function resolveWithEntity(
  input: ResolveWithEntityBase & {
    readonly action: "create-advantage";
    readonly mode: "existing-aspect";
    readonly aspectId: AspectId;
  },
  options?: ResolveActionOptions,
): Result<ResolveWithEntityOutput<CreateAdvantageResolution>, InvokeError>;
export function resolveWithEntity(
  input: ResolveWithEntityBase & {
    readonly action: "attack";
    readonly tradeShiftForBoost?: boolean;
    readonly boostId?: BoostId;
    readonly boostName?: string;
  },
  options?: ResolveActionOptions,
): Result<ResolveWithEntityOutput<AttackResolution>, InvokeError>;
export function resolveWithEntity(
  input: ResolveWithEntityBase & {
    readonly action: "defend";
    readonly boostId?: BoostId;
    readonly boostName?: string;
  },
  options?: ResolveActionOptions,
): Result<ResolveWithEntityOutput<DefendResolution>, InvokeError>;
export function resolveWithEntity(
  input: ResolveWithEntityInput,
  options: ResolveActionOptions = {},
): Result<
  ResolveWithEntityOutput<
    | OvercomeResolution
    | CreateAdvantageResolution
    | AttackResolution
    | DefendResolution
  >,
  InvokeError
> {
  const skillRes = resolveSkillForAction(
    input.entity,
    input.skillId,
    input.action,
    input.skillSwapStuntId,
    options.catalog,
  );
  if (!skillRes.ok) return skillRes;

  const stuntBonusRes = getStuntBonus(
    input.entity,
    skillRes.value.skillId,
    input.action,
    input.activeStuntIds ?? [],
  );
  if (!stuntBonusRes.ok) return stuntBonusRes;

  const effectivePool = input.pool ?? input.entity.fatePoints;
  const invokesRes = applyInvokes({
    ...(effectivePool !== undefined ? { pool: effectivePool } : {}),
    aspects: input.aspects ?? [],
    entity: input.entity,
    invokes: input.invokes ?? [],
    roll: input.roll,
  });
  if (!invokesRes.ok) return invokesRes;

  const totalModifiers =
    (input.modifiers ?? 0) +
    stuntBonusRes.value +
    invokesRes.value.totalBonus;

  const resolveOptions: ResolveActionOptions = {
    ...options,
    allowActionOverride:
      options.allowActionOverride || skillRes.value.usedStuntOverride,
  };

  let updatedEntity = invokesRes.value.entity ?? input.entity;
  if (
    input.pool === undefined &&
    updatedEntity.fatePoints !== undefined &&
    invokesRes.value.pool !== undefined
  ) {
    updatedEntity = {
      ...updatedEntity,
      fatePoints: invokesRes.value.pool,
    };
  }

  const baseAction = {
    actorId: input.entity.id,
    skillId: skillRes.value.skillId,
    rating: skillRes.value.rating,
    roll: invokesRes.value.roll ?? input.roll,
    modifiers: totalModifiers,
    opposition: input.opposition,
  };

  const finish = <T>(res: Result<T, ResolutionError>) => {
    if (!res.ok) return res;
    return ok({
      resolution: res.value,
      entity: updatedEntity,
      ...(invokesRes.value.pool !== undefined
        ? { pool: invokesRes.value.pool }
        : {}),
      aspects: invokesRes.value.aspects,
      events: invokesRes.value.events,
      stuntBonus: stuntBonusRes.value,
      invokeBonus: invokesRes.value.totalBonus,
    });
  };

  switch (input.action) {
    case "overcome": {
      const overcomeInput: OvercomeInput = {
        ...baseAction,
        ...(input.boostId !== undefined ? { boostId: input.boostId } : {}),
        ...(input.boostName !== undefined ? { boostName: input.boostName } : {}),
      };
      return finish(resolveOvercome(overcomeInput, resolveOptions));
    }
    case "create-advantage": {
      const caInput: CreateAdvantageInput =
        input.mode === "existing-aspect"
          ? {
              ...baseAction,
              mode: "existing-aspect",
              aspectId: input.aspectId,
            }
          : {
              ...baseAction,
              mode: "new-aspect",
              aspectId: input.aspectId,
              aspectName: input.aspectName ?? "",
              ...(input.attachedTo !== undefined
                ? { attachedTo: input.attachedTo }
                : {}),
              ...(input.boostId !== undefined ? { boostId: input.boostId } : {}),
              ...(input.boostName !== undefined
                ? { boostName: input.boostName }
                : {}),
              ...(input.createAspectForOpponentOnFail !== undefined
                ? {
                    createAspectForOpponentOnFail:
                      input.createAspectForOpponentOnFail,
                  }
                : {}),
            };
      return finish(resolveCreateAdvantage(caInput, resolveOptions));
    }
    case "attack": {
      const attackInput: AttackInput = {
        ...baseAction,
        ...(input.tradeShiftForBoost !== undefined
          ? { tradeShiftForBoost: input.tradeShiftForBoost }
          : {}),
        ...(input.boostId !== undefined ? { boostId: input.boostId } : {}),
        ...(input.boostName !== undefined ? { boostName: input.boostName } : {}),
      };
      return finish(resolveAttack(attackInput, resolveOptions));
    }
    case "defend": {
      const defendInput: DefendInput = {
        ...baseAction,
        ...(input.boostId !== undefined ? { boostId: input.boostId } : {}),
        ...(input.boostName !== undefined ? { boostName: input.boostName } : {}),
      };
      return finish(resolveDefend(defendInput, resolveOptions));
    }
  }
}
