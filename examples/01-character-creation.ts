import {
  addStunt,
  computeEffectiveRefresh,
  createAspect,
  createCharacter,
  formatLadderRank,
  isErr,
  isOk,
  STANDARD_PYRAMID,
  validateSkillPyramid,
  type Aspect,
  type SkillRatings,
  type Stunt,
} from "fate-core-js";

const skills: SkillRatings = {
  athletics: 4,
  fight: 3,
  notice: 3,
  physique: 2,
  stealth: 2,
  will: 2,
  contacts: 1,
  deceive: 1,
  investigate: 1,
  provoke: 1,
};

const pyramidCheck = validateSkillPyramid(skills, STANDARD_PYRAMID);
if (isErr(pyramidCheck)) {
  console.error("Invalid skill pyramid:", pyramidCheck.error.message);
  process.exit(1);
}

const aspectSpecs: readonly {
  id: string;
  name: string;
  role: "high-concept" | "trouble" | "other";
}[] = [
  {
    id: "hc-cynere",
    name: "Infamous Swashbuckler for Hire",
    role: "high-concept",
  },
  {
    id: "tr-cynere",
    name: "A Price on My Head in Riverton",
    role: "trouble",
  },
  {
    id: "as-cynere-1",
    name: "Never Turn Down a Fair Wager",
    role: "other",
  },
];

const aspects: Aspect[] = [];
for (const spec of aspectSpecs) {
  const result = createAspect({
    id: spec.id,
    name: spec.name,
    kind: "character",
    role: spec.role,
    attachedTo: "cynere",
  });
  if (isOk(result)) {
    aspects.push(result.value);
  }
}

let stunts: readonly Stunt[] = [];
const stuntList: readonly Stunt[] = [
  {
    id: "stunt-riposte",
    name: "Riposte",
    skillId: "fight",
    description: "+2 to Defend with Fight against melee attacks when armed.",
    effect: {
      kind: "bonus",
      action: "defend",
      bonus: 2,
      condition: "Against melee attacks while wielding a blade",
    },
  },
  {
    id: "stunt-acrobat",
    name: "Parkour Dash",
    skillId: "athletics",
    description: "+2 to Overcome movement barriers with Athletics.",
    effect: {
      kind: "bonus",
      action: "overcome",
      bonus: 2,
      condition: "When vaulting or climbing across urban obstacles",
    },
  },
];

for (const stunt of stuntList) {
  const added = addStunt(stunts, stunt, { baseRefresh: 3 });
  if (isOk(added)) {
    stunts = added.value;
  }
}

const effectiveRefresh = computeEffectiveRefresh(3, stunts.length);
const cynere = createCharacter({
  id: "cynere",
  name: "Cynere",
  aspects,
  skills,
  stunts,
});

if (isOk(cynere) && isOk(effectiveRefresh)) {
  const pc = cynere.value;
  console.log(`Character: ${pc.name} (${pc.kind.toUpperCase()})`);
  console.log(`Refresh: ${effectiveRefresh.value} | Fate Points: ${pc.fatePoints?.current}`);
  console.log("Aspects:");
  for (const aspect of pc.aspects) {
    console.log(`  - [${aspect.role}] ${aspect.name}`);
  }
  console.log("Top Skills:");
  console.log(`  - Athletics: ${formatLadderRank(pc.skills.athletics ?? 0)}`);
  console.log(`  - Fight:     ${formatLadderRank(pc.skills.fight ?? 0)}`);
  console.log(`  - Physique:  ${formatLadderRank(pc.skills.physique ?? 0)}`);
  console.log(
    `Stress Tracks: Physical (${pc.stressTracks.physical?.boxes.length} boxes), Mental (${pc.stressTracks.mental?.boxes.length} boxes)`,
  );
  console.log(`Stunts (${pc.stunts.length}): ${pc.stunts.map((s) => s.name).join(", ")}`);
}
