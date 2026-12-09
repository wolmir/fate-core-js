import { err, ok, type DomainError, type Result } from "../core/result";
import type { LadderRank } from "../core/ladder";
import type { Aspect, EntityId } from "../entities/aspects";
import {
  CONSEQUENCE_VALUES,
  type ConsequenceSlot,
} from "../entities/consequences";
import {
  createCharacter,
  createFateEntity,
  type CreateCharacterInput,
  type FateEntity,
  type FateEntityError,
} from "../entities/entity";
import {
  validateSkillColumns,
  type SkillError,
  type SkillRatings,
} from "../entities/skills";
import {
  createStressTrack,
  deriveStressBoxCount,
  findLowestAvailableBox,
  getHighestAvailableBox,
  markStressBox,
} from "../entities/stress";
import type { Stunt } from "../entities/stunts";

export type NamelessNpcTier = "average" | "fair" | "good";

export type NpcPresetError =
  | FateEntityError
  | SkillError
  | DomainError<"INVALID_NAMELESS_SKILLS">
  | DomainError<"TOO_MANY_NAMELESS_ASPECTS">
  | DomainError<"INVALID_MOB_COUNT">
  | DomainError<"INVALID_MOB_SPLIT">
  | DomainError<"INVALID_SHIFTS">;

const NAMELESS_STRESS_BOXES: Readonly<Record<NamelessNpcTier, number>> = {
  average: 0,
  fair: 1,
  good: 2,
};

function validateNamelessSkills(
  skills: SkillRatings,
  tier: NamelessNpcTier,
): Result<SkillRatings, NpcPresetError> {
  const counts: Record<number, number> = {};

  for (const [skillId, rank] of Object.entries(skills)) {
    if (!Number.isInteger(rank) || rank < 0) {
      return err({
        code: "INVALID_SKILL_RATING",
        message: `Skill "${skillId}" has invalid rating ${rank}.`,
      });
    }
    if (rank === 0) continue;
    counts[rank] = (counts[rank] ?? 0) + 1;
  }

  const ones = counts[1] ?? 0;
  const twos = counts[2] ?? 0;
  const threes = counts[3] ?? 0;
  const hasHigher = Object.keys(counts).some((r) => Number(r) > 3);

  if (hasHigher) {
    return err({
      code: "INVALID_NAMELESS_SKILLS",
      message: `Nameless NPCs cannot have skills above +3.`,
    });
  }

  switch (tier) {
    case "average":
      if (twos !== 0 || threes !== 0 || ones < 1 || ones > 2) {
        return err({
          code: "INVALID_NAMELESS_SKILLS",
          message:
            "Average nameless NPCs must have 1 or 2 skills at +1 and no higher skills.",
        });
      }
      break;
    case "fair":
      if (threes !== 0 || twos !== 1 || ones < 1 || ones > 2) {
        return err({
          code: "INVALID_NAMELESS_SKILLS",
          message:
            "Fair nameless NPCs must have one +2 skill and 1 or 2 skills at +1.",
        });
      }
      break;
    case "good":
      if (threes !== 1 || twos !== 1 || ones < 1 || ones > 2) {
        return err({
          code: "INVALID_NAMELESS_SKILLS",
          message:
            "Good nameless NPCs must have one +3 skill, one +2 skill, and 1 or 2 skills at +1.",
        });
      }
      break;
  }

  return ok(skills);
}

export interface CreateNamelessNpcInput {
  readonly id: EntityId;
  readonly name: string;
  readonly tier?: NamelessNpcTier;
  readonly aspects?: readonly Aspect[];
  readonly skills: SkillRatings;
}

/** Creates an Average, Fair, or Good Nameless NPC with tier-appropriate skills and stress. */
export function createNamelessNpc(
  input: CreateNamelessNpcInput,
): Result<FateEntity, NpcPresetError> {
  const tier = input.tier ?? "average";
  const aspects = input.aspects ?? [];

  if (aspects.length > 2) {
    return err({
      code: "TOO_MANY_NAMELESS_ASPECTS",
      message: `Nameless NPCs can have at most 2 aspects (got ${aspects.length}).`,
    });
  }

  const skillCheck = validateNamelessSkills(input.skills, tier);
  if (!skillCheck.ok) return skillCheck;

  const stressTrack = createStressTrack("stress", NAMELESS_STRESS_BOXES[tier]);
  if (!stressTrack.ok) return stressTrack;

  return createFateEntity({
    id: input.id,
    name: input.name,
    kind: "npc",
    aspects,
    skills: skillCheck.value,
    stressTracks: { stress: stressTrack.value },
    consequences: [],
  });
}

export interface CreateSupportingNpcInput {
  readonly id: EntityId;
  readonly name: string;
  readonly aspects?: readonly Aspect[];
  readonly skills: SkillRatings;
  readonly stunts?: readonly Stunt[];
  readonly includeModerateConsequence?: boolean;
  readonly physicalSkillId?: string;
  readonly mentalSkillId?: string;
  readonly validateColumns?: boolean;
}

/** Creates a Supporting NPC with column-validated skills, physical/mental stress, and mild/moderate consequences. */
export function createSupportingNpc(
  input: CreateSupportingNpcInput,
): Result<FateEntity, NpcPresetError> {
  if (input.validateColumns !== false) {
    let maxRank = 4;
    for (const rank of Object.values(input.skills)) {
      if (rank > maxRank) maxRank = rank;
    }
    const columnCheck = validateSkillColumns(input.skills, {
      cap: maxRank,
      totalPoints: Number.MAX_SAFE_INTEGER,
    });
    if (!columnCheck.ok) return columnCheck;
  }

  const physicalRating =
    input.skills[input.physicalSkillId ?? "physique"] ?? 0;
  const mentalRating = input.skills[input.mentalSkillId ?? "will"] ?? 0;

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

  const consequences: ConsequenceSlot[] = [
    {
      id: "mild",
      severity: "mild",
      value: CONSEQUENCE_VALUES.mild,
      state: { status: "empty" },
    },
  ];

  if (input.includeModerateConsequence) {
    consequences.push({
      id: "moderate",
      severity: "moderate",
      value: CONSEQUENCE_VALUES.moderate,
      state: { status: "empty" },
    });
  }

  if (physicalRating >= 5) {
    consequences.push({
      id: "mild-physical",
      severity: "mild",
      value: CONSEQUENCE_VALUES.mild,
      restrictedTo: "physical",
      state: { status: "empty" },
    });
  }

  if (mentalRating >= 5) {
    consequences.push({
      id: "mild-mental",
      severity: "mild",
      value: CONSEQUENCE_VALUES.mild,
      restrictedTo: "mental",
      state: { status: "empty" },
    });
  }

  return createFateEntity({
    id: input.id,
    name: input.name,
    kind: "npc",
    aspects: input.aspects,
    skills: input.skills,
    stunts: input.stunts,
    stressTracks: {
      physical: physicalTrack.value,
      mental: mentalTrack.value,
    },
    consequences,
  });
}

export type CreateMainNpcInput = Omit<CreateCharacterInput, "kind">;

/** Creates a Main NPC using full PC-equivalent tracks and consequences (without a PC Fate Point pool). */
export function createMainNpc(
  input: CreateMainNpcInput,
): Result<FateEntity, FateEntityError> {
  return createCharacter({
    ...input,
    kind: "npc",
  });
}

export interface NamelessMob {
  readonly id: EntityId;
  readonly name: string;
  readonly tier: NamelessNpcTier;
  readonly members: readonly FateEntity[];
  readonly takenOutCount: number;
}

export interface CreateNamelessMobInput {
  readonly id: EntityId;
  readonly name: string;
  readonly tier?: NamelessNpcTier;
  readonly count: number;
  readonly aspects?: readonly Aspect[];
  readonly skills: SkillRatings;
}

/** Groups multiple identical Nameless NPCs into a single mob. */
export function createNamelessMob(
  input: CreateNamelessMobInput,
): Result<NamelessMob, NpcPresetError> {
  if (!Number.isInteger(input.count) || input.count < 1) {
    return err({
      code: "INVALID_MOB_COUNT",
      message: "Mob count must be an integer >= 1.",
    });
  }

  const tier = input.tier ?? "average";
  const members: FateEntity[] = [];

  for (let i = 0; i < input.count; i += 1) {
    const member = createNamelessNpc({
      id: `${input.id}-${i + 1}`,
      name: `${input.name} #${i + 1}`,
      tier,
      aspects: input.aspects,
      skills: input.skills,
    });
    if (!member.ok) return member;
    members.push(member.value);
  }

  return ok({
    id: input.id,
    name: input.name.trim(),
    tier,
    members,
    takenOutCount: 0,
  });
}

/** Computes a mob's effective skill rating (`base + (remainingMembers - 1)`). */
export function getMobSkillRating(
  mob: NamelessMob,
  skillId: string,
): LadderRank {
  const lead = mob.members[0];
  if (!lead) return 0;
  const base = lead.skills[skillId] ?? 0;
  if (base < 1) return 0;
  return base + (mob.members.length - 1);
}

export interface ApplyMobHitResult {
  readonly mob: NamelessMob;
  readonly takenOutNow: number;
  readonly remainingCount: number;
}

/** Applies incoming hit shifts to a mob, sequentially absorbing or taking out members with overflow. */
export function applyMobHit(
  mob: NamelessMob,
  shifts: number,
): Result<ApplyMobHitResult, NpcPresetError> {
  if (!Number.isInteger(shifts) || shifts < 1) {
    return err({
      code: "INVALID_SHIFTS",
      message: "Incoming hit shifts must be a positive integer.",
    });
  }

  let remainingShifts = shifts;
  let takenOutNow = 0;
  const nextMembers: FateEntity[] = [];

  for (const member of mob.members) {
    if (remainingShifts <= 0) {
      nextMembers.push(member);
      continue;
    }

    const track = member.stressTracks.stress;
    const boxValue = track
      ? findLowestAvailableBox(track, remainingShifts)
      : undefined;

    if (track && boxValue !== undefined) {
      const marked = markStressBox(track, boxValue);
      if (!marked.ok) return marked;
      nextMembers.push({
        ...member,
        stressTracks: {
          ...member.stressTracks,
          stress: marked.value,
        },
      });
      remainingShifts = 0;
    } else {
      const costToTakeOut = (track ? getHighestAvailableBox(track) : 0) + 1;
      remainingShifts = Math.max(0, remainingShifts - costToTakeOut);
      takenOutNow += 1;
    }
  }

  return ok({
    mob: {
      ...mob,
      members: nextMembers,
      takenOutCount: mob.takenOutCount + takenOutNow,
    },
    takenOutNow,
    remainingCount: nextMembers.length,
  });
}

/** Splits a mob into smaller mobs whose sizes sum to the remaining active members. */
export function splitMob(
  mob: NamelessMob,
  counts: readonly number[],
): Result<readonly NamelessMob[], NpcPresetError> {
  if (counts.length === 0) {
    return err({
      code: "INVALID_MOB_SPLIT",
      message: "At least one target mob size is required.",
    });
  }

  let total = 0;
  for (const count of counts) {
    if (!Number.isInteger(count) || count < 1) {
      return err({
        code: "INVALID_MOB_SPLIT",
        message: "Each split mob count must be an integer >= 1.",
      });
    }
    total += count;
  }

  if (total !== mob.members.length) {
    return err({
      code: "INVALID_MOB_SPLIT",
      message: `Split counts sum to ${total}, but mob has ${mob.members.length} active member(s).`,
    });
  }

  const groups: NamelessMob[] = [];
  let offset = 0;
  for (let i = 0; i < counts.length; i += 1) {
    const size = counts[i] ?? 0;
    groups.push({
      id: `${mob.id}-group-${i + 1}`,
      name: `${mob.name} (Group ${i + 1})`,
      tier: mob.tier,
      members: mob.members.slice(offset, offset + size),
      takenOutCount: 0,
    });
    offset += size;
  }

  return ok(groups);
}
