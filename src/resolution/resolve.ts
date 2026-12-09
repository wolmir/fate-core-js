import { computeShifts, type LadderRank, type Shifts } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import {
  createAspect,
  createBoost,
  type Aspect,
  type AspectError,
  type AspectId,
  type Boost,
  type BoostId,
  type EntityId,
} from "../entities/aspects";
import {
  canUseSkillForAction,
  type ActionType,
  type SkillCatalog,
  type SkillId,
} from "../entities/skills";
import {
  computeOppositionTotal,
  computeRollTotal,
  type ActionRollInput,
} from "./actions";
import { classifyOutcome, type Outcome } from "./outcomes";

export type ResolutionError =
  | AspectError
  | DomainError<"SKILL_ACTION_NOT_ALLOWED">
  | DomainError<"UNKNOWN_SKILL">;

export interface ResolutionSummary {
  readonly action: ActionType;
  readonly outcome: Outcome;
  readonly actorTotal: LadderRank;
  readonly oppositionTotal: LadderRank;
  readonly shifts: Shifts;
}

export interface ResolveActionOptions {
  readonly catalog?: SkillCatalog;
  readonly allowActionOverride?: boolean;
}

function validateSkillPermission(
  skillId: SkillId,
  action: ActionType,
  options: ResolveActionOptions = {},
): Result<void, ResolutionError> {
  if (!options.catalog || options.allowActionOverride) {
    return ok(undefined);
  }
  const definition = options.catalog[skillId];
  if (!definition) {
    return err({
      code: "UNKNOWN_SKILL",
      message: `Skill "${skillId}" is not in the provided skill catalog.`,
    });
  }
  if (!canUseSkillForAction(definition, action)) {
    return err({
      code: "SKILL_ACTION_NOT_ALLOWED",
      message: `Skill "${definition.name}" cannot be used for "${action}" without a stunt or GM permission.`,
    });
  }
  return ok(undefined);
}

function evaluateBase(
  action: ActionType,
  input: ActionRollInput,
  options: ResolveActionOptions = {},
): Result<ResolutionSummary, ResolutionError> {
  const perm = validateSkillPermission(input.skillId, action, options);
  if (!perm.ok) return perm;

  const actorTotal = computeRollTotal(
    input.rating,
    input.roll,
    input.modifiers ?? 0,
  );
  const oppositionTotal = computeOppositionTotal(input.opposition);
  const shifts = computeShifts(actorTotal, oppositionTotal);
  const outcome = classifyOutcome(shifts);

  return ok({
    action,
    outcome,
    actorTotal,
    oppositionTotal,
    shifts,
  });
}

// --- Overcome ---

export interface OvercomeInput extends ActionRollInput {
  readonly boostId?: BoostId;
  readonly boostName?: string;
}

export type OvercomeResolution = ResolutionSummary &
  (
    | { readonly result: "fail-or-serious-cost" }
    | { readonly result: "succeed-at-minor-cost" }
    | { readonly result: "succeed" }
    | { readonly result: "succeed-with-boost"; readonly boost: Boost }
  );

/** Resolves an Overcome roll across all four Fate outcomes. */
export function resolveOvercome(
  input: OvercomeInput,
  options?: ResolveActionOptions,
): Result<OvercomeResolution, ResolutionError> {
  const base = evaluateBase("overcome", input, options);
  if (!base.ok) return base;

  const summary = base.value;
  switch (summary.outcome) {
    case "fail":
      return ok({ ...summary, result: "fail-or-serious-cost" });
    case "tie":
      return ok({ ...summary, result: "succeed-at-minor-cost" });
    case "succeed":
      return ok({ ...summary, result: "succeed" });
    case "succeed-with-style":
      return ok({
        ...summary,
        result: "succeed-with-boost",
        boost: createBoost({
          id: input.boostId ?? `boost-${input.actorId}`,
          ownerId: input.actorId,
          ...(input.boostName !== undefined ? { name: input.boostName } : {}),
        }),
      });
  }
}

// --- Create an Advantage ---

export type CreateAdvantageInput = ActionRollInput &
  (
    | {
        readonly mode: "new-aspect";
        readonly aspectId: AspectId;
        readonly aspectName: string;
        readonly attachedTo?: EntityId;
        readonly boostId?: BoostId;
        readonly boostName?: string;
        readonly createAspectForOpponentOnFail?: boolean;
      }
    | {
        readonly mode: "existing-aspect";
        readonly aspectId: AspectId;
      }
  );

export type CreateAdvantageResolution = ResolutionSummary &
  (
    | {
        readonly mode: "new-aspect";
        readonly result: "fail-no-aspect";
      }
    | {
        readonly mode: "new-aspect";
        readonly result: "fail-opponent-advantage";
        readonly aspect: Aspect;
      }
    | {
        readonly mode: "new-aspect";
        readonly result: "tie-boost";
        readonly boost: Boost;
      }
    | {
        readonly mode: "new-aspect";
        readonly result: "succeed-new-aspect";
        readonly aspect: Aspect;
      }
    | {
        readonly mode: "existing-aspect";
        readonly result: "fail-opponent-free-invoke";
        readonly aspectId: AspectId;
        readonly opponentFreeInvokes: 1;
      }
    | {
        readonly mode: "existing-aspect";
        readonly result: "add-free-invokes";
        readonly aspectId: AspectId;
        readonly freeInvokesAdded: 1 | 2;
      }
  );

/** Resolves a Create an Advantage roll for either a new situation aspect or an existing aspect. */
export function resolveCreateAdvantage(
  input: CreateAdvantageInput,
  options?: ResolveActionOptions,
): Result<CreateAdvantageResolution, ResolutionError> {
  const base = evaluateBase("create-advantage", input, options);
  if (!base.ok) return base;

  const summary = base.value;

  if (input.mode === "existing-aspect") {
    switch (summary.outcome) {
      case "fail":
        return ok({
          ...summary,
          mode: "existing-aspect",
          result: "fail-opponent-free-invoke",
          aspectId: input.aspectId,
          opponentFreeInvokes: 1,
        });
      case "tie":
      case "succeed":
        return ok({
          ...summary,
          mode: "existing-aspect",
          result: "add-free-invokes",
          aspectId: input.aspectId,
          freeInvokesAdded: 1,
        });
      case "succeed-with-style":
        return ok({
          ...summary,
          mode: "existing-aspect",
          result: "add-free-invokes",
          aspectId: input.aspectId,
          freeInvokesAdded: 2,
        });
    }
  }

  switch (summary.outcome) {
    case "fail": {
      if (input.createAspectForOpponentOnFail) {
        const aspect = createAspect({
          id: input.aspectId,
          name: input.aspectName,
          kind: "situation",
          freeInvokes: 1,
          ...(input.attachedTo !== undefined
            ? { attachedTo: input.attachedTo }
            : {}),
        });
        if (!aspect.ok) return aspect;
        return ok({
          ...summary,
          mode: "new-aspect",
          result: "fail-opponent-advantage",
          aspect: aspect.value,
        });
      }
      return ok({
        ...summary,
        mode: "new-aspect",
        result: "fail-no-aspect",
      });
    }
    case "tie":
      return ok({
        ...summary,
        mode: "new-aspect",
        result: "tie-boost",
        boost: createBoost({
          id: input.boostId ?? `boost-${input.aspectId}`,
          ownerId: input.actorId,
          ...(input.boostName !== undefined
            ? { name: input.boostName }
            : { name: input.aspectName }),
          ...(input.attachedTo !== undefined
            ? { attachedTo: input.attachedTo }
            : {}),
        }),
      });
    case "succeed":
    case "succeed-with-style": {
      const freeInvokes = summary.outcome === "succeed-with-style" ? 2 : 1;
      const aspect = createAspect({
        id: input.aspectId,
        name: input.aspectName,
        kind: "situation",
        freeInvokes,
        ...(input.attachedTo !== undefined
          ? { attachedTo: input.attachedTo }
          : {}),
      });
      if (!aspect.ok) return aspect;
      return ok({
        ...summary,
        mode: "new-aspect",
        result: "succeed-new-aspect",
        aspect: aspect.value,
      });
    }
  }
}

// --- Attack ---

export interface AttackInput extends ActionRollInput {
  readonly tradeShiftForBoost?: boolean;
  readonly boostId?: BoostId;
  readonly boostName?: string;
}

export type AttackResolution = ResolutionSummary &
  (
    | { readonly result: "miss"; readonly hitShifts: 0 }
    | { readonly result: "tie-boost"; readonly hitShifts: 0; readonly boost: Boost }
    | {
        readonly result: "hit";
        readonly hitShifts: number;
        readonly boost?: Boost;
      }
  );

/** Resolves an Attack roll, optionally trading 1 shift for a Boost on succeed with style. */
export function resolveAttack(
  input: AttackInput,
  options?: ResolveActionOptions,
): Result<AttackResolution, ResolutionError> {
  const base = evaluateBase("attack", input, options);
  if (!base.ok) return base;

  const summary = base.value;
  switch (summary.outcome) {
    case "fail":
      return ok({ ...summary, result: "miss", hitShifts: 0 });
    case "tie":
      return ok({
        ...summary,
        result: "tie-boost",
        hitShifts: 0,
        boost: createBoost({
          id: input.boostId ?? `boost-${input.actorId}`,
          ownerId: input.actorId,
          ...(input.boostName !== undefined ? { name: input.boostName } : {}),
        }),
      });
    case "succeed":
      return ok({ ...summary, result: "hit", hitShifts: summary.shifts });
    case "succeed-with-style": {
      if (input.tradeShiftForBoost) {
        return ok({
          ...summary,
          result: "hit",
          hitShifts: summary.shifts - 1,
          boost: createBoost({
            id: input.boostId ?? `boost-${input.actorId}`,
            ownerId: input.actorId,
            ...(input.boostName !== undefined ? { name: input.boostName } : {}),
          }),
        });
      }
      return ok({ ...summary, result: "hit", hitShifts: summary.shifts });
    }
  }
}

// --- Defend ---

export interface DefendInput extends ActionRollInput {
  readonly boostId?: BoostId;
  readonly boostName?: string;
}

export type DefendResolution = ResolutionSummary &
  (
    | { readonly result: "fail" }
    | { readonly result: "tie-opponent-boost"; readonly opponentBoost: Boost }
    | { readonly result: "succeed" }
    | { readonly result: "succeed-with-boost"; readonly boost: Boost }
  );

/** Resolves a Defend roll against an active or passive threat. */
export function resolveDefend(
  input: DefendInput,
  options?: ResolveActionOptions,
): Result<DefendResolution, ResolutionError> {
  const base = evaluateBase("defend", input, options);
  if (!base.ok) return base;

  const summary = base.value;
  switch (summary.outcome) {
    case "fail":
      return ok({ ...summary, result: "fail" });
    case "tie":
      return ok({
        ...summary,
        result: "tie-opponent-boost",
        opponentBoost: createBoost({
          id: input.boostId ?? `boost-opp-${input.actorId}`,
          ...(input.opposition.kind === "active"
            ? { ownerId: input.opposition.actorId }
            : {}),
          ...(input.boostName !== undefined ? { name: input.boostName } : {}),
        }),
      });
    case "succeed":
      return ok({ ...summary, result: "succeed" });
    case "succeed-with-style":
      return ok({
        ...summary,
        result: "succeed-with-boost",
        boost: createBoost({
          id: input.boostId ?? `boost-${input.actorId}`,
          ownerId: input.actorId,
          ...(input.boostName !== undefined ? { name: input.boostName } : {}),
        }),
      });
  }
}
