import type { LadderRank } from "../core/ladder";
import { err, ok, type DomainError, type Result } from "../core/result";
import type { Aspect, AspectId, EntityId } from "../entities/aspects";

export type ZoneId = string;
export type SceneId = string;

export interface ZoneConnection {
  readonly targetZoneId: ZoneId;
  readonly barrierRank?: LadderRank;
  readonly barrierAspectId?: AspectId;
}

export interface Zone {
  readonly id: ZoneId;
  readonly name: string;
  readonly aspects: readonly Aspect[];
  readonly connections: readonly ZoneConnection[];
}

export interface Scene {
  readonly id: SceneId;
  readonly name: string;
  readonly aspects: readonly Aspect[];
  readonly zones: Readonly<Record<ZoneId, Zone>>;
  readonly entityLocations: Readonly<Record<EntityId, ZoneId>>;
}

export type SceneError =
  | DomainError<"EMPTY_SCENE_NAME">
  | DomainError<"EMPTY_ZONE_NAME">
  | DomainError<"ZONE_NOT_FOUND">
  | DomainError<"DUPLICATE_ZONE_ID">
  | DomainError<"MOVEMENT_REQUIRES_OVERCOME">;

export interface CreateSceneInput {
  readonly id: SceneId;
  readonly name: string;
  readonly aspects?: readonly Aspect[];
  readonly zones?: readonly Zone[];
}

/** Creates a Scene with zones, connections, and scene aspects. */
export function createScene(
  input: CreateSceneInput,
): Result<Scene, SceneError> {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_SCENE_NAME",
      message: "Scene name cannot be empty.",
    });
  }

  const zones: Record<ZoneId, Zone> = {};
  for (const zone of input.zones ?? []) {
    if (zones[zone.id] !== undefined) {
      return err({
        code: "DUPLICATE_ZONE_ID",
        message: `Duplicate zone id "${zone.id}".`,
      });
    }
    zones[zone.id] = zone;
  }

  return ok({
    id: input.id,
    name: trimmedName,
    aspects: input.aspects ?? [],
    zones,
    entityLocations: {},
  });
}

/** Creates a Zone within a Scene. */
export function createZone(input: {
  readonly id: ZoneId;
  readonly name: string;
  readonly aspects?: readonly Aspect[];
  readonly connections?: readonly ZoneConnection[];
}): Result<Zone, SceneError> {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    return err({
      code: "EMPTY_ZONE_NAME",
      message: "Zone name cannot be empty.",
    });
  }

  return ok({
    id: input.id,
    name: trimmedName,
    aspects: input.aspects ?? [],
    connections: input.connections ?? [],
  });
}

export function addZone(scene: Scene, zone: Zone): Result<Scene, SceneError> {
  if (scene.zones[zone.id] !== undefined) {
    return err({
      code: "DUPLICATE_ZONE_ID",
      message: `Zone "${zone.id}" already exists in scene "${scene.name}".`,
    });
  }

  return ok({
    ...scene,
    zones: {
      ...scene.zones,
      [zone.id]: zone,
    },
  });
}

export interface ConnectZonesInput {
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly bidirectional?: boolean;
  readonly barrierRank?: LadderRank;
  readonly barrierAspectId?: AspectId;
}

/** Connects two zones in a Scene with an optional barrier difficulty. */
export function connectZones(
  scene: Scene,
  input: ConnectZonesInput,
): Result<Scene, SceneError> {
  const fromZone = scene.zones[input.fromZoneId];
  if (!fromZone) {
    return err({
      code: "ZONE_NOT_FOUND",
      message: `Zone "${input.fromZoneId}" not found.`,
    });
  }

  const toZone = scene.zones[input.toZoneId];
  if (!toZone) {
    return err({
      code: "ZONE_NOT_FOUND",
      message: `Zone "${input.toZoneId}" not found.`,
    });
  }

  const forward: ZoneConnection = {
    targetZoneId: input.toZoneId,
    ...(input.barrierRank !== undefined ? { barrierRank: input.barrierRank } : {}),
    ...(input.barrierAspectId !== undefined
      ? { barrierAspectId: input.barrierAspectId }
      : {}),
  };

  const nextZones: Record<ZoneId, Zone> = {
    ...scene.zones,
    [fromZone.id]: {
      ...fromZone,
      connections: [...fromZone.connections, forward],
    },
  };

  if (input.bidirectional !== false && fromZone.id !== toZone.id) {
    const reverse: ZoneConnection = {
      targetZoneId: input.fromZoneId,
      ...(input.barrierRank !== undefined ? { barrierRank: input.barrierRank } : {}),
      ...(input.barrierAspectId !== undefined
        ? { barrierAspectId: input.barrierAspectId }
        : {}),
    };
    nextZones[toZone.id] = {
      ...toZone,
      connections: [...toZone.connections, reverse],
    };
  }

  return ok({
    ...scene,
    zones: nextZones,
  });
}

export function placeEntityInZone(
  scene: Scene,
  entityId: EntityId,
  zoneId: ZoneId,
): Result<Scene, SceneError> {
  if (!scene.zones[zoneId]) {
    return err({
      code: "ZONE_NOT_FOUND",
      message: `Zone "${zoneId}" not found in scene "${scene.name}".`,
    });
  }

  return ok({
    ...scene,
    entityLocations: {
      ...scene.entityLocations,
      [entityId]: zoneId,
    },
  });
}

/** Returns true if an entity can move between two connected zones without an Overcome roll. */
export function canMoveFreely(
  scene: Scene,
  entityId: EntityId,
  targetZoneId: ZoneId,
): boolean {
  const currentZoneId = scene.entityLocations[entityId];
  if (!currentZoneId) return false;
  if (currentZoneId === targetZoneId) return true;

  const currentZone = scene.zones[currentZoneId];
  if (!currentZone) return false;

  const connection = currentZone.connections.find(
    (c) => c.targetZoneId === targetZoneId,
  );
  if (!connection) return false;

  return (
    connection.barrierRank === undefined &&
    connection.barrierAspectId === undefined
  );
}

export interface MoveEntityOptions {
  readonly overcomeSucceeded?: boolean;
}

/** Moves an entity between zones, enforcing barrier rules unless `overcomeSucceeded` is true. */
export function moveEntity(
  scene: Scene,
  entityId: EntityId,
  targetZoneId: ZoneId,
  options: MoveEntityOptions = {},
): Result<Scene, SceneError> {
  if (!scene.zones[targetZoneId]) {
    return err({
      code: "ZONE_NOT_FOUND",
      message: `Zone "${targetZoneId}" not found in scene "${scene.name}".`,
    });
  }

  if (!canMoveFreely(scene, entityId, targetZoneId) && !options.overcomeSucceeded) {
    return err({
      code: "MOVEMENT_REQUIRES_OVERCOME",
      message: `Moving "${entityId}" to zone "${targetZoneId}" requires a successful Overcome roll.`,
    });
  }

  return ok({
    ...scene,
    entityLocations: {
      ...scene.entityLocations,
      [entityId]: targetZoneId,
    },
  });
}
