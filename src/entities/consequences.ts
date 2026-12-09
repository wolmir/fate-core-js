import type { LadderRank, Shifts } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import {
  createAspect,
  type Aspect,
  type AspectError,
  type AspectId,
  type EntityId,
} from "./aspects";
import {
  getHighestAvailableBox,
  markStressBox,
  type StressError,
  type StressTrack,
} from "./stress";

/** Standard Fate Core consequence severities (`mild` = 2, `moderate` = 4, `severe` = 6). */
export type ConsequenceSeverity = "mild" | "moderate" | "severe";

/** Shift absorption value per consequence severity. */
export const CONSEQUENCE_VALUES: Readonly<Record<ConsequenceSeverity, number>> = {
  mild: 2,
  moderate: 4,
  severe: 6,
};

/** Base passive opposition difficulty to start recovering a consequence. */
export const CONSEQUENCE_RECOVERY_DIFFICULTY: Readonly<
  Record<ConsequenceSeverity, LadderRank>
> = {
  mild: 2,
  moderate: 4,
  severe: 6,
};

export type ConsequenceState =
  | { readonly status: "empty" }
  | { readonly status: "active"; readonly aspect: Aspect }
  | { readonly status: "recovering"; readonly aspect: Aspect };

/** Character consequence slot, optionally restricted to a specific harm type (e.g., `"physical"`). */
export interface ConsequenceSlot {
  readonly id: string;
  readonly severity: ConsequenceSeverity;
  readonly value: number;
  readonly restrictedTo?: string;
  readonly state: ConsequenceState;
}

export type ConsequenceError =
  | AspectError
  | StressError
  | DomainError<"SLOT_NOT_FOUND">
  | DomainError<"SLOT_ALREADY_OCCUPIED">
  | DomainError<"SLOT_RESTRICTED_HARM_TYPE">
  | DomainError<"CONSEQUENCE_NOT_ACTIVE">
  | DomainError<"CONSEQUENCE_NOT_RECOVERING">
  | DomainError<"INVALID_SHIFTS">
  | DomainError<"INSUFFICIENT_ABSORPTION">;

export interface CreateDefaultConsequenceSlotsInput {
  readonly physicalSkillRating?: LadderRank;
  readonly mentalSkillRating?: LadderRank;
}

/** Builds standard mild/moderate/severe slots plus bonus restricted mild slots at skill `+5+`. */
export function createDefaultConsequenceSlots(
  input: CreateDefaultConsequenceSlotsInput = {},
): readonly ConsequenceSlot[] {
  const slots: ConsequenceSlot[] = [
    {
      id: "mild",
      severity: "mild",
      value: CONSEQUENCE_VALUES.mild,
      state: { status: "empty" },
    },
    {
      id: "moderate",
      severity: "moderate",
      value: CONSEQUENCE_VALUES.moderate,
      state: { status: "empty" },
    },
    {
      id: "severe",
      severity: "severe",
      value: CONSEQUENCE_VALUES.severe,
      state: { status: "empty" },
    },
  ];

  if ((input.physicalSkillRating ?? 0) >= 5) {
    slots.push({
      id: "mild-physical",
      severity: "mild",
      value: CONSEQUENCE_VALUES.mild,
      restrictedTo: "physical",
      state: { status: "empty" },
    });
  }

  if ((input.mentalSkillRating ?? 0) >= 5) {
    slots.push({
      id: "mild-mental",
      severity: "mild",
      value: CONSEQUENCE_VALUES.mild,
      restrictedTo: "mental",
      state: { status: "empty" },
    });
  }

  return slots;
}

export interface TakeConsequenceInput {
  readonly aspectId: AspectId;
  readonly name: string;
  readonly harmType: string;
  readonly attachedTo?: EntityId;
}

export function takeConsequence(
  slot: ConsequenceSlot,
  input: TakeConsequenceInput,
): Result<ConsequenceSlot, ConsequenceError> {
  if (slot.state.status !== "empty") {
    return err({
      code: "SLOT_ALREADY_OCCUPIED",
      message: `Consequence slot "${slot.id}" is already occupied.`,
    });
  }

  if (slot.restrictedTo !== undefined && slot.restrictedTo !== input.harmType) {
    return err({
      code: "SLOT_RESTRICTED_HARM_TYPE",
      message: `Consequence slot "${slot.id}" only accepts "${slot.restrictedTo}" harm.`,
    });
  }

  const aspectResult = createAspect({
    id: input.aspectId,
    name: input.name,
    kind: "consequence",
    freeInvokes: 1,
    ...(input.attachedTo !== undefined ? { attachedTo: input.attachedTo } : {}),
  });
  if (!aspectResult.ok) return aspectResult;

  return ok({
    ...slot,
    state: { status: "active", aspect: aspectResult.value },
  });
}

export function startConsequenceRecovery(
  slot: ConsequenceSlot,
  newName?: string,
): Result<ConsequenceSlot, ConsequenceError> {
  if (slot.state.status !== "active") {
    return err({
      code: "CONSEQUENCE_NOT_ACTIVE",
      message: `Consequence slot "${slot.id}" does not have an active consequence.`,
    });
  }

  let aspect = slot.state.aspect;
  if (newName !== undefined) {
    const trimmed = newName.trim();
    if (trimmed.length === 0) {
      return err({
        code: "EMPTY_ASPECT_NAME",
        message: "Renamed consequence aspect cannot be empty.",
      });
    }
    aspect = { ...aspect, name: trimmed };
  }

  return ok({
    ...slot,
    state: { status: "recovering", aspect },
  });
}

export function clearConsequence(
  slot: ConsequenceSlot,
): Result<ConsequenceSlot, ConsequenceError> {
  if (slot.state.status !== "recovering") {
    return err({
      code: "CONSEQUENCE_NOT_RECOVERING",
      message: `Consequence slot "${slot.id}" must be recovering before it can be cleared.`,
    });
  }

  return ok({
    ...slot,
    state: { status: "empty" },
  });
}

export function getRecoveryDifficulty(
  severity: ConsequenceSeverity,
  selfTreating = false,
): LadderRank {
  return CONSEQUENCE_RECOVERY_DIFFICULTY[severity] + (selfTreating ? 2 : 0);
}

export interface ChosenConsequence {
  readonly slotId: string;
  readonly aspectId: AspectId;
  readonly name: string;
}

export interface AbsorbHitInput {
  readonly track: StressTrack;
  readonly slots: readonly ConsequenceSlot[];
  readonly harmType: string;
  readonly shifts: Shifts;
  readonly attachedTo?: EntityId;
  readonly stressBoxValue?: number;
  readonly consequences?: readonly ChosenConsequence[];
}

export interface AbsorbHitResult {
  readonly track: StressTrack;
  readonly slots: readonly ConsequenceSlot[];
  readonly absorbed: number;
  readonly createdAspects: readonly Aspect[];
}

export function absorbHit(
  input: AbsorbHitInput,
): Result<AbsorbHitResult, ConsequenceError> {
  if (!Number.isInteger(input.shifts) || input.shifts < 1) {
    return err({
      code: "INVALID_SHIFTS",
      message: "Incoming hit shifts must be a positive integer.",
    });
  }

  let nextTrack = input.track;
  const nextSlots = [...input.slots];
  let absorbed = 0;
  const createdAspects: Aspect[] = [];

  for (const choice of input.consequences ?? []) {
    const slotIndex = nextSlots.findIndex((s) => s.id === choice.slotId);
    if (slotIndex === -1) {
      return err({
        code: "SLOT_NOT_FOUND",
        message: `Consequence slot "${choice.slotId}" not found.`,
      });
    }

    const currentSlot = nextSlots[slotIndex];
    if (!currentSlot) {
      return err({
        code: "SLOT_NOT_FOUND",
        message: `Consequence slot "${choice.slotId}" not found.`,
      });
    }

    const updated = takeConsequence(currentSlot, {
      aspectId: choice.aspectId,
      name: choice.name,
      harmType: input.harmType,
      ...(input.attachedTo !== undefined ? { attachedTo: input.attachedTo } : {}),
    });
    if (!updated.ok) return updated;

    nextSlots[slotIndex] = updated.value;
    if (updated.value.state.status === "active") {
      createdAspects.push(updated.value.state.aspect);
    }
    absorbed += currentSlot.value;
  }

  if (input.stressBoxValue !== undefined) {
    const trackResult = markStressBox(nextTrack, input.stressBoxValue);
    if (!trackResult.ok) return trackResult;
    nextTrack = trackResult.value;
    absorbed += input.stressBoxValue;
  }

  if (absorbed < input.shifts) {
    return err({
      code: "INSUFFICIENT_ABSORPTION",
      message: `Absorbed ${absorbed} shift(s), which is less than the ${input.shifts}-shift hit.`,
    });
  }

  return ok({
    track: nextTrack,
    slots: nextSlots,
    absorbed,
    createdAspects,
  });
}

export function canAbsorbHit(
  track: StressTrack,
  slots: readonly ConsequenceSlot[],
  shifts: Shifts,
  harmType: string,
): boolean {
  if (shifts <= 0) return true;

  let maxConsequenceAbsorption = 0;
  for (const slot of slots) {
    if (
      slot.state.status === "empty" &&
      (slot.restrictedTo === undefined || slot.restrictedTo === harmType)
    ) {
      maxConsequenceAbsorption += slot.value;
    }
  }

  const maxStressAbsorption = getHighestAvailableBox(track);
  return maxConsequenceAbsorption + maxStressAbsorption >= shifts;
}
