import {
  absorbEntityHit,
  advanceTurn,
  computeTurnOrder,
  concedePcInConflict,
  connectZones,
  createCharacter,
  createConflict,
  createScene,
  createZone,
  DEFAULT_SKILL_CATALOG,
  endConflict,
  getCurrentActorId,
  isOk,
  moveEntity,
  placeEntityInZone,
  resolveAttack,
  resolveCreateAdvantage,
  resolveOvercome,
  type FatePointPool,
} from "fate-core-js";

const landingRes = createZone({ id: "landing", name: "Upper Landing" });
const hallRes = createZone({ id: "hall", name: "Grand Hall" });
const landonRes = createCharacter({
  id: "landon",
  name: "Landon",
  skills: { notice: 3, fight: 3, athletics: 2, physique: 2 },
});
const sentinelRes = createCharacter({
  id: "sentinel",
  name: "Clockwork Sentinel",
  kind: "npc",
  skills: { notice: 1, fight: 4, physique: 3 },
});

if (!isOk(landingRes) || !isOk(hallRes) || !isOk(landonRes) || !isOk(sentinelRes)) {
  process.exit(1);
}

let landon = landonRes.value;
let sentinel = sentinelRes.value;

// Build a 2-zone scene with a Good (+3) collapsed chandelier barrier between zones
const sceneRes = createScene({
  id: "manor-ambush",
  name: "Manor Ambush",
  zones: [landingRes.value, hallRes.value],
});
if (!isOk(sceneRes)) process.exit(1);

let scene = sceneRes.value;
const connected = connectZones(scene, {
  fromZoneId: "landing",
  toZoneId: "hall",
  barrierRank: 3,
});
if (!isOk(connected)) process.exit(1);
scene = connected.value;

const placed1 = placeEntityInZone(scene, landon.id, "landing");
if (!isOk(placed1)) process.exit(1);
const placed2 = placeEntityInZone(placed1.value, sentinel.id, "hall");
if (!isOk(placed2)) process.exit(1);
scene = placed2.value;

// Start physical conflict and inspect turn order
const conflictRes = createConflict({
  id: "ambush-1",
  type: "physical",
  participants: [landon, sentinel],
});
if (!isOk(conflictRes)) process.exit(1);

let conflict = conflictRes.value;
console.log("Turn order:", computeTurnOrder([landon, sentinel], "physical"));
console.log("Exchange", conflict.exchange, "current actor:", getCurrentActorId(conflict));

// Landon's turn: Overcome the barrier to leap down into the Grand Hall
const leap = resolveOvercome(
  {
    actorId: landon.id,
    skillId: "athletics",
    rating: landon.skills.athletics ?? 0,
    roll: [1, 1, 0, 0], // +4 total vs +3 barrier
    opposition: { kind: "passive", rank: 3 },
  },
  { catalog: DEFAULT_SKILL_CATALOG },
);

if (isOk(leap) && leap.value.result !== "fail-or-serious-cost") {
  const moved = moveEntity(scene, landon.id, "hall", { overcomeSucceeded: true });
  if (isOk(moved)) {
    scene = moved.value;
    console.log(`${landon.name} moved to ${scene.entityLocations[landon.id]}`);
  }
}

// Landon's ally or next turn: Create an Advantage ("Toppled Table")
const advantage = resolveCreateAdvantage(
  {
    actorId: landon.id,
    skillId: "fight",
    rating: landon.skills.fight ?? 0,
    roll: [1, 0, 0, 0], // +4 vs +2
    opposition: { kind: "passive", rank: 2 },
    mode: "new-aspect",
    aspectId: "toppled-table",
    aspectName: "Toppled Oak Table",
  },
  { catalog: DEFAULT_SKILL_CATALOG },
);
if (isOk(advantage) && advantage.value.result === "succeed-new-aspect") {
  console.log(`Created aspect: "${advantage.value.aspect.name}" (${advantage.value.aspect.freeInvokes} free invoke)`);
}

// Advance to Sentinel's turn
conflict = advanceTurn(conflict);
console.log("Current actor:", getCurrentActorId(conflict));

// Sentinel attacks Landon with a strong hit
const attack = resolveAttack(
  {
    actorId: sentinel.id,
    skillId: "fight",
    rating: sentinel.skills.fight ?? 0,
    roll: [1, 1, 1, 0], // +7 total
    opposition: {
      kind: "active",
      actorId: landon.id,
      skillId: "fight",
      rating: landon.skills.fight ?? 0,
      roll: [0, 0, 0, -1], // +2 total -> 5 shifts!
    },
  },
  { catalog: DEFAULT_SKILL_CATALOG },
);

if (isOk(attack) && attack.value.result === "hit") {
  console.log(`Sentinel hits for ${attack.value.hitShifts} shifts!`);

  // Landon absorbs 5 shifts using his 3-point stress box + Mild Consequence (2)
  const absorbed = absorbEntityHit(landon, {
    harmType: "physical",
    shifts: attack.value.hitShifts,
    stressBoxValue: 3,
    consequences: [{ slotId: "mild", aspectId: "conseq-bruised-ribs", name: "Bruised Ribs" }],
  });

  if (isOk(absorbed)) {
    landon = absorbed.value.entity;
    console.log(
      `Landon absorbed ${absorbed.value.absorbed} shifts; new consequence: "${absorbed.value.createdAspects[0]?.name}"`,
    );
  }
}

// Rather than risk being Taken Out, Landon concedes and earns escrowed Fate Points
if (landon.fatePoints) {
  const conceded = concedePcInConflict(conflict, landon.id, landon.fatePoints, 1);
  if (isOk(conceded)) {
    conflict = conceded.value.conflict;
    const updatedPool: FatePointPool = conceded.value.fatePoints;
    landon = { ...landon, fatePoints: updatedPool };
    console.log(
      `Landon conceded! Fate Points: ${landon.fatePoints?.current} (pending at conflict end: ${landon.fatePoints?.pendingEndOfConflict})`,
    );
  }
}

// End conflict: stress boxes clear, escrowed concession Fate Points pay out, consequences remain
const [afterLandon, afterSentinel] = endConflict([landon, sentinel]);
console.log(
  `Conflict ended. Landon Fate Points: ${afterLandon?.fatePoints?.current}, physical stress checked: ${afterLandon?.stressTracks.physical?.boxes.filter((b) => b.checked).length}, Sentinel: ${afterSentinel?.stressTracks.physical?.boxes.filter((b) => b.checked).length}`,
);
