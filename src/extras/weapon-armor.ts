import { err, ok, type DomainError, type Result } from "../core/result";
import {
  createBoost,
  type Boost,
  type BoostId,
  type EntityId,
} from "../entities/aspects";
import {
  resolveAttack,
  type AttackInput,
  type AttackResolution,
  type ResolutionError,
  type ResolveActionOptions,
} from "../resolution/resolve";

/** Errors produced by Weapon and Armor rating validation. */
export type WeaponArmorError =
  | DomainError<"INVALID_WEAPON_RATING">
  | DomainError<"INVALID_ARMOR_RATING">;

/** Optional Weapon/Armor ratings and Boost metadata for `applyWeaponAndArmor`. */
export interface WeaponArmorOptions {
  readonly weaponRating?: number;
  readonly armorRating?: number;
  readonly attackerId?: EntityId;
  readonly boostId?: BoostId;
  readonly boostName?: string;
}

function validateNonNegativeInt(
  value: number,
  code: WeaponArmorError["code"],
  label: string,
): Result<number, WeaponArmorError> {
  if (!Number.isInteger(value) || value < 0) {
    return err({
      code,
      message: `${label} must be a non-negative integer (got ${value}).`,
    });
  }
  return ok(value);
}

function resolveNegatedHitBoost(
  existingBoost: Boost | undefined,
  options: WeaponArmorOptions,
): Boost {
  const ownerId = options.attackerId ?? existingBoost?.ownerId;
  const boostId =
    options.boostId ??
    existingBoost?.id ??
    (ownerId !== undefined ? `boost-${ownerId}` : "boost-armor");
  const name = options.boostName ?? existingBoost?.name;

  return createBoost({
    id: boostId,
    ...(ownerId !== undefined ? { ownerId } : {}),
    ...(name !== undefined ? { name } : {}),
  });
}

/** Applies SRD Weapon and Armor ratings to an `AttackResolution` (ties with Weapon>0 deal shifts; armor<=0 yields a Boost). */
export function applyWeaponAndArmor(
  resolution: AttackResolution,
  options: WeaponArmorOptions = {},
): Result<AttackResolution, WeaponArmorError> {
  const weaponCheck = validateNonNegativeInt(
    options.weaponRating ?? 0,
    "INVALID_WEAPON_RATING",
    "Weapon rating",
  );
  if (!weaponCheck.ok) return weaponCheck;

  const armorCheck = validateNonNegativeInt(
    options.armorRating ?? 0,
    "INVALID_ARMOR_RATING",
    "Armor rating",
  );
  if (!armorCheck.ok) return armorCheck;

  const weaponRating = weaponCheck.value;
  const armorRating = armorCheck.value;

  switch (resolution.result) {
    case "miss":
      return ok(resolution);

    case "tie-boost": {
      if (weaponRating === 0) {
        return ok(resolution);
      }

      const effectiveShifts = weaponRating - armorRating;
      if (effectiveShifts > 0) {
        return ok({
          action: resolution.action,
          outcome: resolution.outcome,
          actorTotal: resolution.actorTotal,
          oppositionTotal: resolution.oppositionTotal,
          shifts: resolution.shifts,
          result: "hit",
          hitShifts: effectiveShifts,
        });
      }

      return ok({
        action: resolution.action,
        outcome: resolution.outcome,
        actorTotal: resolution.actorTotal,
        oppositionTotal: resolution.oppositionTotal,
        shifts: resolution.shifts,
        result: "tie-boost",
        hitShifts: 0,
        boost: resolveNegatedHitBoost(resolution.boost, options),
      });
    }

    case "hit": {
      const effectiveShifts =
        resolution.hitShifts + weaponRating - armorRating;
      if (effectiveShifts > 0) {
        return ok({
          ...resolution,
          result: "hit",
          hitShifts: effectiveShifts,
        });
      }

      return ok({
        action: resolution.action,
        outcome: resolution.outcome,
        actorTotal: resolution.actorTotal,
        oppositionTotal: resolution.oppositionTotal,
        shifts: resolution.shifts,
        result: "tie-boost",
        hitShifts: 0,
        boost: resolveNegatedHitBoost(resolution.boost, options),
      });
    }
  }
}

/** Resolves an Attack roll and applies optional SRD Weapon and Armor ratings in one step. */
export function resolveAttackWithWeaponAndArmor(
  input: AttackInput,
  weaponArmorOptions: WeaponArmorOptions = {},
  resolveOptions?: ResolveActionOptions,
): Result<AttackResolution, ResolutionError | WeaponArmorError> {
  const attackResult = resolveAttack(input, resolveOptions);
  if (!attackResult.ok) return attackResult;

  return applyWeaponAndArmor(attackResult.value, {
    attackerId: input.actorId,
    ...(input.boostId !== undefined ? { boostId: input.boostId } : {}),
    ...(input.boostName !== undefined ? { boostName: input.boostName } : {}),
    ...weaponArmorOptions,
  });
}
