import { err, ok, type DomainError, type Result } from "../core/result";
import type { EntityId } from "../entities/aspects";
import { clearEntityStress, type FateEntity } from "../entities/entity";
import {
  concedeConflict,
  concedeGmConflict,
  endConflictFatePoints,
  type FatePointError,
  type FatePointPool,
  type GmFatePool,
} from "../entities/fate-points";
import type { SkillId } from "../entities/skills";

export type ConflictType = "physical" | "mental";

const INITIATIVE_SKILLS: Readonly<
  Record<ConflictType, readonly [SkillId, SkillId, SkillId]>
> = {
  physical: ["notice", "athletics", "physique"],
  mental: ["empathy", "rapport", "will"],
};

/** Computes Conflict turn order (Notice/Physique for physical, Empathy/Will for mental). */
export function computeTurnOrder(
  participants: readonly FateEntity[],
  conflictType: ConflictType,
): readonly EntityId[] {
  const [primary, secondary, tertiary] = INITIATIVE_SKILLS[conflictType];

  const indexed = participants.map((entity, index) => ({
    entity,
    index,
  }));

  indexed.sort((a, b) => {
    const a1 = a.entity.skills[primary] ?? 0;
    const b1 = b.entity.skills[primary] ?? 0;
    if (b1 !== a1) return b1 - a1;

    const a2 = a.entity.skills[secondary] ?? 0;
    const b2 = b.entity.skills[secondary] ?? 0;
    if (b2 !== a2) return b2 - a2;

    const a3 = a.entity.skills[tertiary] ?? 0;
    const b3 = b.entity.skills[tertiary] ?? 0;
    if (b3 !== a3) return b3 - a3;

    return a.index - b.index;
  });

  return indexed.map((entry) => entry.entity.id);
}

export interface ConflictState {
  readonly id: string;
  readonly type: ConflictType;
  readonly turnOrder: readonly EntityId[];
  readonly currentTurnIndex: number;
  readonly exchange: number;
  readonly activeParticipantIds: readonly EntityId[];
  readonly concededIds: readonly EntityId[];
  readonly takenOutIds: readonly EntityId[];
}

export type ConflictError =
  | FatePointError
  | DomainError<"NO_CONFLICT_PARTICIPANTS">
  | DomainError<"PARTICIPANT_NOT_ACTIVE">;

/** Initializes a Conflict with computed turn order. */
export function createConflict(input: {
  readonly id: string;
  readonly type: ConflictType;
  readonly participants: readonly FateEntity[];
}): Result<ConflictState, ConflictError> {
  if (input.participants.length === 0) {
    return err({
      code: "NO_CONFLICT_PARTICIPANTS",
      message: "A conflict requires at least one participant.",
    });
  }

  const turnOrder = computeTurnOrder(input.participants, input.type);
  return ok({
    id: input.id,
    type: input.type,
    turnOrder,
    currentTurnIndex: 0,
    exchange: 1,
    activeParticipantIds: [...turnOrder],
    concededIds: [],
    takenOutIds: [],
  });
}

export function getCurrentActorId(conflict: ConflictState): EntityId | undefined {
  return conflict.turnOrder[conflict.currentTurnIndex];
}

export function advanceTurn(conflict: ConflictState): ConflictState {
  if (conflict.activeParticipantIds.length === 0) {
    return conflict;
  }

  const total = conflict.turnOrder.length;
  for (let step = 1; step <= total; step += 1) {
    const rawNext = conflict.currentTurnIndex + step;
    const nextIndex = rawNext % total;
    const wrapped = rawNext >= total;
    const candidate = conflict.turnOrder[nextIndex];
    if (candidate && conflict.activeParticipantIds.includes(candidate)) {
      return {
        ...conflict,
        currentTurnIndex: nextIndex,
        exchange: wrapped ? conflict.exchange + 1 : conflict.exchange,
      };
    }
  }

  return conflict;
}

/** Concedes a PC in a Conflict, awarding 1 Fate Point plus 1 per consequence taken in the conflict. */
export function concedePcInConflict(
  conflict: ConflictState,
  participantId: EntityId,
  pool: FatePointPool,
  consequencesTakenInConflict: number,
): Result<
  { readonly conflict: ConflictState; readonly fatePoints: FatePointPool },
  ConflictError
> {
  if (!conflict.activeParticipantIds.includes(participantId)) {
    return err({
      code: "PARTICIPANT_NOT_ACTIVE",
      message: `Participant "${participantId}" is not active in conflict "${conflict.id}".`,
    });
  }

  const awarded = concedeConflict(pool, consequencesTakenInConflict);
  if (!awarded.ok) return awarded;

  return ok({
    fatePoints: awarded.value.state,
    conflict: {
      ...conflict,
      activeParticipantIds: conflict.activeParticipantIds.filter(
        (id) => id !== participantId,
      ),
      concededIds: [...conflict.concededIds, participantId],
    },
  });
}

/** Concedes an NPC in a Conflict, adding GM carry-over Fate Points. */
export function concedeNpcInConflict(
  conflict: ConflictState,
  participantId: EntityId,
  gmPool: GmFatePool,
  input: { readonly npcConsequencesTaken: number; readonly endsScene: boolean },
): Result<
  { readonly conflict: ConflictState; readonly gmPool: GmFatePool },
  ConflictError
> {
  if (!conflict.activeParticipantIds.includes(participantId)) {
    return err({
      code: "PARTICIPANT_NOT_ACTIVE",
      message: `Participant "${participantId}" is not active in conflict "${conflict.id}".`,
    });
  }

  const updated = concedeGmConflict(gmPool, input);
  if (!updated.ok) return updated;

  return ok({
    gmPool: updated.value.state,
    conflict: {
      ...conflict,
      activeParticipantIds: conflict.activeParticipantIds.filter(
        (id) => id !== participantId,
      ),
      concededIds: [...conflict.concededIds, participantId],
    },
  });
}

/** Marks a participant as Taken Out in the current Conflict. */
export function markTakenOut(
  conflict: ConflictState,
  participantId: EntityId,
): Result<ConflictState, ConflictError> {
  if (!conflict.activeParticipantIds.includes(participantId)) {
    return err({
      code: "PARTICIPANT_NOT_ACTIVE",
      message: `Participant "${participantId}" is not active in conflict "${conflict.id}".`,
    });
  }

  return ok({
    ...conflict,
    activeParticipantIds: conflict.activeParticipantIds.filter(
      (id) => id !== participantId,
    ),
    takenOutIds: [...conflict.takenOutIds, participantId],
  });
}

/** Clears all participants' stress tracks and pays out escrowed concession Fate Points at the end of a Conflict. */
export function endConflict(
  participants: readonly FateEntity[],
): readonly FateEntity[] {
  return participants.map((entity) => {
    const cleared = clearEntityStress(entity);
    if (!cleared.fatePoints) return cleared;
    return {
      ...cleared,
      fatePoints: endConflictFatePoints(cleared.fatePoints).state,
    };
  });
}
