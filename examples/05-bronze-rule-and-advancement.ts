import {
  absorbEntityHit,
  advanceSkillByOne,
  createAspect,
  createCharacter,
  createFateEntity,
  createStressTrack,
  DEFAULT_SKILL_CATALOG,
  gainMajorMilestoneRefresh,
  isOk,
  purchaseStuntOnMilestone,
  renameEntityAspect,
  resolveAttack,
  swapSkillRanks,
  swapStunt,
} from "fate-core-js";

// --- Part 1: The Bronze Rule (Fate Fractal) ---
// Model a collapsing rope bridge as a FateEntity with aspects, skills, and stress.
const bridgeAspect = createAspect({
  id: "bridge-rotten",
  name: "Frayed Hemp & Rotting Planks",
  kind: "situation",
  attachedTo: "rope-bridge",
});
const bridgeStress = createStressTrack("physical", 3);

if (isOk(bridgeAspect) && isOk(bridgeStress)) {
  const bridgeRes = createFateEntity({
    id: "rope-bridge",
    name: "Gorge Rope Bridge",
    kind: "extra",
    aspects: [bridgeAspect.value],
    skills: { physique: 2 },
    stressTracks: { physical: bridgeStress.value },
  });

  if (isOk(bridgeRes)) {
    let bridge = bridgeRes.value;
    const slash = resolveAttack(
      {
        actorId: "cynere",
        skillId: "fight",
        rating: 4,
        roll: [1, 0, 0, 0], // +5 total
        opposition: {
          kind: "active",
          actorId: bridge.id,
          skillId: "physique",
          rating: bridge.skills.physique ?? 0,
          roll: [0, 0, 0, 0], // +2 total -> 3 shifts
        },
      },
      { catalog: DEFAULT_SKILL_CATALOG },
    );

    if (isOk(slash) && slash.value.result === "hit") {
      const damaged = absorbEntityHit(bridge, {
        harmType: "physical",
        shifts: slash.value.hitShifts,
        stressBoxValue: 3,
      });
      if (isOk(damaged)) {
        bridge = damaged.value.entity;
        console.log(
          `${bridge.name} took ${slash.value.hitShifts} shifts; box 3 checked: ${bridge.stressTracks.physical?.boxes[2]?.checked}`,
        );
      }
    }
  }
}

// --- Part 2: Character Advancement (Minor, Significant, Major Milestones) ---
const hc = createAspect({
  id: "hc-zird",
  name: "Arcane Scholar of the Collegium",
  kind: "character",
  role: "high-concept",
});
const trouble = createAspect({
  id: "tr-zird",
  name: "My Rivals Want My Research",
  kind: "character",
  role: "trouble",
});

if (!isOk(hc) || !isOk(trouble)) process.exit(1);

const zirdRes = createCharacter({
  id: "zird",
  name: "Zird",
  aspects: [hc.value, trouble.value],
  skills: {
    lore: 4,
    investigate: 3,
    will: 3,
    academics: 2,
    rapport: 2,
    notice: 2,
    athletics: 1,
    contacts: 1,
    empathy: 1,
    resources: 1,
  },
  stunts: [
    {
      id: "stunt-scholar",
      name: "Walking Encyclopedia",
      skillId: "lore",
      description: "+2 to Lore Overcome rolls on ancient history.",
      effect: {
        kind: "bonus",
        action: "overcome",
        bonus: 2,
        condition: "Ancient history questions",
      },
    },
  ],
});

if (isOk(zirdRes)) {
  let zird = zirdRes.value;

  // Minor Milestone: swap two skill ranks, rename Trouble, swap a stunt
  zird = swapSkillRanks(zird, "academics", "will");
  const renamedTrouble = renameEntityAspect(
    zird,
    "tr-zird",
    "Hunted by the Obsidian Cabal",
    "minor",
  );
  if (isOk(renamedTrouble)) zird = renamedTrouble.value;

  const swappedStunt = swapStunt(zird, "stunt-scholar", {
    id: "stunt-ward-breaker",
    name: "Ward Breaker",
    skillId: "lore",
    description: "+2 to Overcome magical barriers with Lore.",
    effect: {
      kind: "bonus",
      action: "overcome",
      bonus: 2,
      condition: "Against arcane wards and seals",
    },
  });
  if (isOk(swappedStunt)) zird = swappedStunt.value;
  console.log("After Minor Milestone -> Will:", zird.skills.will, "| Stunt:", zird.stunts[0]?.name);

  // Significant Milestone: advance a skill by +1 and buy a new stunt
  const raisedNotice = advanceSkillByOne(zird, "notice", { milestone: "significant" });
  if (isOk(raisedNotice)) zird = raisedNotice.value;

  const boughtStunt = purchaseStuntOnMilestone(
    zird,
    {
      id: "stunt-ritualist",
      name: "Battlefield Ritualist",
      skillId: "lore",
      description: "Use Lore to Create an Advantage with arcane sigils.",
      effect: {
        kind: "bonus",
        action: "create-advantage",
        bonus: 2,
        condition: "When preparing sigils in combat",
      },
    },
    3,
  );
  if (isOk(boughtStunt)) zird = boughtStunt.value;
  console.log("After Significant Milestone -> Notice:", zird.skills.notice, "| Stunts:", zird.stunts.length);

  // Major Milestone: +1 Refresh, advance skill past +4 cap, rename High Concept
  const refreshed = gainMajorMilestoneRefresh(zird);
  if (isOk(refreshed)) zird = refreshed.value;

  const legendaryLore = advanceSkillByOne(zird, "lore", { milestone: "major" });
  if (isOk(legendaryLore)) zird = legendaryLore.value;

  const newHc = renameEntityAspect(zird, "hc-zird", "Archmage of the Sunken Spire", "major");
  if (isOk(newHc)) zird = newHc.value;

  console.log(
    `After Major Milestone -> Refresh: ${zird.fatePoints?.refresh}, Lore: +${zird.skills.lore}, High Concept: "${zird.aspects[0]?.name}"`,
  );
}
