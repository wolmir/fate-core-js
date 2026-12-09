import {
  acceptCompel,
  consumeFreeInvoke,
  createBoost,
  createFatePointPool,
  createGmFatePool,
  DEFAULT_SKILL_CATALOG,
  endScene,
  isOk,
  promoteBoostToAspect,
  recordHostileInvoke,
  refuseCompel,
  resolveCreateAdvantage,
  spendFatePoint,
  spendGmFatePoint,
} from "fate-core-js";

const poolRes = createFatePointPool({ refresh: 3 });
const gmRes = createGmFatePool(2); // 2 PCs in the scene

if (!isOk(poolRes) || !isOk(gmRes)) {
  process.exit(1);
}

let pcPool = poolRes.value;
let gmPool = gmRes.value;
console.log(`Start of scene -> PC Fate Points: ${pcPool.current}, GM Pool: ${gmPool.current}`);

// 1. GM compels the PC's Trouble aspect; PC accepts (+1 Fate Point)
const accepted = acceptCompel(pcPool);
pcPool = accepted.state;
console.log("Compel accepted:", accepted.events[0]);

// 2. GM compels again later; PC refuses (-1 Fate Point)
const refused = refuseCompel(pcPool);
if (isOk(refused)) {
  pcPool = refused.value.state;
  console.log("Compel refused:", refused.value.events[0]);
}

// 3. PC creates an advantage and gets a Tie -> earns a Boost
const advantage = resolveCreateAdvantage(
  {
    actorId: "zird",
    skillId: "lore",
    rating: 4,
    roll: [0, 0, -1, -1], // +2 total
    opposition: { kind: "passive", rank: 2 },
    mode: "new-aspect",
    aspectId: "weakness-ward",
    aspectName: "Cracked Arcane Ward",
  },
  { catalog: DEFAULT_SKILL_CATALOG },
);

if (isOk(advantage) && advantage.value.result === "tie-boost") {
  console.log(`Tie on Create Advantage -> gained Boost: "${advantage.value.boost.name}"`);

  // Promote that boost into a full situation aspect with a free invoke
  const promoted = promoteBoostToAspect(advantage.value.boost, {
    id: "aspect-ward-exposed",
    name: "Ward Matrix Exposed",
    freeInvokesFromAction: 0,
    attachedTo: "golem",
  });

  if (isOk(promoted)) {
    console.log(`Promoted to Aspect "${promoted.value.name}" (${promoted.value.freeInvokes} free invoke)`);
    const afterFreeInvoke = consumeFreeInvoke(promoted.value);
    if (isOk(afterFreeInvoke)) {
      console.log(`Used free invoke -> remaining: ${afterFreeInvoke.value.freeInvokes}`);
    }
  }
} else {
  // Fallback demonstration of standalone createBoost
  const boost = createBoost({ id: "b-1", name: "Off Balance", ownerId: "zird" });
  console.log("Created boost:", boost.name);
}

// 4. PC spends a Fate Point to invoke an aspect (+2)
const spent = spendFatePoint(pcPool, "invoke");
if (isOk(spent)) {
  pcPool = spent.value.state;
  console.log("PC spent Fate Point:", spent.value.events[0]);
}

// 5. GM spends a Fate Point to hostile-invoke the PC's aspect
const gmSpent = spendGmFatePoint(gmPool);
const hostile = recordHostileInvoke(pcPool, 1);
if (isOk(gmSpent) && isOk(hostile)) {
  gmPool = gmSpent.value.state;
  pcPool = hostile.value.state;
  console.log(`Hostile invoke recorded (pending end of scene: ${pcPool.pendingEndOfScene})`);
}

// 6. Scene ends -> pending hostile invokes pay out to the PC
const ended = endScene(pcPool);
pcPool = ended.state;
console.log("End of scene:", ended.events[0]);
