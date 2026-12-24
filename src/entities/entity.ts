import type { Shifts } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import type { Aspect, AspectId, Boost, BoostId, EntityId } from "./aspects";
import {
  absorbHit,
  canAbsorbHit,
  createDefaultConsequenceSlots,
  type ChosenConsequence,
  type ConsequenceError,
  type ConsequenceSlot,
} from "./consequences";
import {
  createFatePointPool,
  DEFAULT_REFRESH,
  type FatePointError,
  type FatePointPool,
} from "./fate-points";
import type { SkillCatalog, SkillRatings } from "./skills";
import {
  clearStressTrack,
  createStressTrack,
  deriveStressBoxCount,
  type StressError,
  type StressTrack,
} from "./stress";
import {
  computeEffectiveRefresh,
  DEFAULT_FREE_STUNTS,
  type Stunt,
  type StuntError,
} from "./stunts";

/** Bronze Rule entity classification. */
export type EntityKind =
  | "pc"
  | "npc"
  | "extra"
  | "zone"
  | "scene"
  | "game"
  | "custom";

/** Composable Bronze Rule entity (PC, NPC, Zone, Scene, Extra, or Hazard). */
export interface FateEntity {
  readonly id: EntityId;
  readonly name: string;
  readonly kind: EntityKind;
  readonly aspects: readonly Aspect[];
  readonly boosts: readonly Boost[];
  readonly skills: SkillRatings;
  readonly stunts: readonly Stunt[];
  readonly stressTracks: Readonly<Record<string, StressTrack>>;
  readonly consequences: readonly ConsequenceSlot[];
  readonly fatePoints?: FatePointPool;
  readonly extras?: readonly FateEntity[];
}

export type FateEntityError =
  | FatePointError
  | StuntError
  | StressError
  | ConsequenceError
  | DomainError<"EMPTY_ENTITY_NAME">
  | DomainError<"ASPECT_NOT_FOUND">
  | DomainError<"BOOST_NOT_FOUND">
  | DomainError<"STRESS_TRACK_NOT_FOUND">;

export interface CreateFateEntityInput {
  readonly id: EntityId;
  readonly name: string;
  readonly kind: EntityKind;
  readonly aspects?: readonly Aspect[];
  readonly boosts?: readonly Boost[];
  readonly skills?: SkillRatings;
  readonly stunts?: readonly Stunt[];
  readonly stressTracks?: Readonly<Record<string, StressTrack>>;
  readonly consequences?: readonly ConsequenceSlot[];
  readonly fatePoints?: FatePointPool;
  readonly extras?: readonly FateEntity[];
}

export function createFateEntity(
  input: CreateFateEntityInput,
): Result<FateEntity, FateEntityError> {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_ENTITY_NAME",
      message: "Entity name cannot be empty.",
    });
  }

  return ok({
    id: input.id,
    name: trimmedName,
    kind: input.kind,
    aspects: input.aspects ?? [],
    boosts: input.boosts ?? [],
    skills: input.skills ?? {},
    stunts: input.stunts ?? [],
    stressTracks: input.stressTracks ?? {},
    consequences: input.consequences ?? [],
    ...(input.fatePoints !== undefined ? { fatePoints: input.fatePoints } : {}),
    ...(input.extras !== undefined ? { extras: input.extras } : {}),
  });
}

export interface CreateCharacterInput {
  readonly id: EntityId;
  readonly name: string;
  readonly kind?: "pc" | "npc";
  readonly aspects?: readonly Aspect[];
  readonly boosts?: readonly Boost[];
  readonly skills?: SkillRatings;
  readonly stunts?: readonly Stunt[];
  readonly baseRefresh?: number;
  readonly freeStunts?: number;
  readonly currentFatePoints?: number;
  readonly catalog?: SkillCatalog;
  readonly physicalSkillId?: string;
  readonly mentalSkillId?: string;
  readonly extras?: readonly FateEntity[];
}

function findStressSkillId(
  catalog: SkillCatalog | undefined,
  trackId: string,
  fallback: string,
): string {
  if (catalog) {
    for (const def of Object.values(catalog)) {
      if (def.stressBonus?.trackId === trackId) {
        return def.id;
      }
    }
  }
  return fallback;
}

export function createCharacter(
  input: CreateCharacterInput,
): Result<FateEntity, FateEntityError> {
  const kind = input.kind ?? "pc";
  const skills = input.skills ?? {};
  const stunts = input.stunts ?? [];

  const physicalSkillId =
    input.physicalSkillId ??
    findStressSkillId(input.catalog, "physical", "physique");
  const mentalSkillId =
    input.mentalSkillId ?? findStressSkillId(input.catalog, "mental", "will");

  const physicalRating = skills[physicalSkillId] ?? 0;
  const mentalRating = skills[mentalSkillId] ?? 0;

  const physicalTrack = createStressTrack(
    "physical",
    deriveStressBoxCount(physicalRating),
  );
  if (!physicalTrack.ok) return physicalTrack;

  const mentalTrack = createStressTrack(
    "mental",
    deriveStressBoxCount(mentalRating),
  );
  if (!mentalTrack.ok) return mentalTrack;

  const consequences = createDefaultConsequenceSlots({
    physicalSkillRating: physicalRating,
    mentalSkillRating: mentalRating,
  });

  let fatePoints: FatePointPool | undefined;
  if (kind === "pc") {
    const baseRefresh = input.baseRefresh ?? DEFAULT_REFRESH;
    const refreshResult = computeEffectiveRefresh(
      baseRefresh,
      stunts.length,
      input.freeStunts ?? DEFAULT_FREE_STUNTS,
    );
    if (!refreshResult.ok) return refreshResult;

    const poolResult = createFatePointPool({
      refresh: refreshResult.value,
      baseRefresh,
      ...(input.currentFatePoints !== undefined
        ? { current: input.currentFatePoints }
        : {}),
    });
    if (!poolResult.ok) return poolResult;
    fatePoints = poolResult.value;
  }

  return createFateEntity({
    id: input.id,
    name: input.name,
    kind,
    aspects: input.aspects,
    boosts: input.boosts,
    skills,
    stunts,
    stressTracks: {
      physical: physicalTrack.value,
      mental: mentalTrack.value,
    },
    consequences,
    ...(fatePoints !== undefined ? { fatePoints } : {}),
    ...(input.extras !== undefined ? { extras: input.extras } : {}),
  });
}

export function getEntityAspects(entity: FateEntity): readonly Aspect[] {
  const consequenceAspects: Aspect[] = [];
  for (const slot of entity.consequences) {
    if (slot.state.status === "active" || slot.state.status === "recovering") {
      consequenceAspects.push(slot.state.aspect);
    }
  }
  return [...entity.aspects, ...consequenceAspects];
}

export function addEntityAspect(
  entity: FateEntity,
  aspect: Aspect,
): FateEntity {
  return {
    ...entity,
    aspects: [...entity.aspects, aspect],
  };
}

export function removeEntityAspect(
  entity: FateEntity,
  aspectId: AspectId,
): Result<FateEntity, FateEntityError> {
  const index = entity.aspects.findIndex((a) => a.id === aspectId);
  if (index === -1) {
    return err({
      code: "ASPECT_NOT_FOUND",
      message: `Aspect "${aspectId}" not found on entity "${entity.name}".`,
    });
  }

  return ok({
    ...entity,
    aspects: [
      ...entity.aspects.slice(0, index),
      ...entity.aspects.slice(index + 1),
    ],
  });
}

export function addEntityBoost(entity: FateEntity, boost: Boost): FateEntity {
  return {
    ...entity,
    boosts: [...entity.boosts, boost],
  };
}

export function consumeEntityBoost(
  entity: FateEntity,
  boostId: BoostId,
): Result<{ readonly entity: FateEntity; readonly boost: Boost }, FateEntityError> {
  const index = entity.boosts.findIndex((b) => b.id === boostId);
  if (index === -1) {
    return err({
      code: "BOOST_NOT_FOUND",
      message: `Boost "${boostId}" not found on entity "${entity.name}".`,
    });
  }

  const boost = entity.boosts[index];
  if (!boost) {
    return err({
      code: "BOOST_NOT_FOUND",
      message: `Boost "${boostId}" not found on entity "${entity.name}".`,
    });
  }

  return ok({
    boost,
    entity: {
      ...entity,
      boosts: [
        ...entity.boosts.slice(0, index),
        ...entity.boosts.slice(index + 1),
      ],
    },
  });
}

export interface AbsorbEntityHitInput {
  readonly harmType: string;
  readonly shifts: Shifts;
  readonly stressBoxValue?: number;
  readonly consequences?: readonly ChosenConsequence[];
}

export interface AbsorbEntityHitResult {
  readonly entity: FateEntity;
  readonly absorbed: number;
  readonly createdAspects: readonly Aspect[];
}

export function absorbEntityHit(
  entity: FateEntity,
  input: AbsorbEntityHitInput,
): Result<AbsorbEntityHitResult, FateEntityError> {
  const track = entity.stressTracks[input.harmType];
  if (!track) {
    return err({
      code: "STRESS_TRACK_NOT_FOUND",
      message: `Entity "${entity.name}" has no "${input.harmType}" stress track.`,
    });
  }

  const absorbed = absorbHit({
    track,
    slots: entity.consequences,
    harmType: input.harmType,
    shifts: input.shifts,
    attachedTo: entity.id,
    ...(input.stressBoxValue !== undefined
      ? { stressBoxValue: input.stressBoxValue }
      : {}),
    ...(input.consequences !== undefined
      ? { consequences: input.consequences }
      : {}),
  });
  if (!absorbed.ok) return absorbed;

  return ok({
    absorbed: absorbed.value.absorbed,
    createdAspects: absorbed.value.createdAspects,
    entity: {
      ...entity,
      stressTracks: {
        ...entity.stressTracks,
        [input.harmType]: absorbed.value.track,
      },
      consequences: absorbed.value.slots,
    },
  });
}

export function canEntityAbsorbHit(
  entity: FateEntity,
  shifts: Shifts,
  harmType: string,
): boolean {
  const track = entity.stressTracks[harmType];
  if (!track) return false;
  return canAbsorbHit(track, entity.consequences, shifts, harmType);
}

export function clearEntityStress(entity: FateEntity): FateEntity {
  const clearedTracks: Record<string, StressTrack> = {};
  for (const [trackId, track] of Object.entries(entity.stressTracks)) {
    clearedTracks[trackId] = clearStressTrack(track);
  }
  return {
    ...entity,
    stressTracks: clearedTracks,
  };
}
