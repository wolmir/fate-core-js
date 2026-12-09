import {
  absorbEntityHit,
  clearConsequence,
  concedeGmConflict,
  createAspect,
  createCharacter,
  createGmFatePool,
  createNamelessNpc,
  createSupportingNpc,
  DEFAULT_SKILL_CATALOG,
  endScene,
  getRecoveryDifficulty,
  isOk,
  recordHostileInvoke,
  resolveOvercome,
  resolveWithEntity,
  startConsequenceRecovery,
  startGmScene,
  startSession,
} from "fate-core-js";

// --- Scene 1: Encounter with SRD NPCs & resolveWithEntity ---
const alleyAspectRes = createAspect({
  id: "asp-alley-steam",
  name: "Blinding Steam Vents",
  kind: "situation",
  freeInvokes: 1,
});
const cynereRes = createCharacter({
  id: "cynere",
  name: "Cynere",
  skills: { fight: 4, athletics: 3, physique: 2, notice: 2 },
  stunts: [
    {
      id: "stunt-dirty-fighting",
      name: "Dirty Fighting",
      skillId: "fight",
      description: "+2 to Fight attacks when exploiting environmental hazards.",
      effect: {
        kind: "bonus",
        action: "attack",
        bonus: 2,
        condition: "When exploiting environmental hazards",
      },
    },
  ],
});
const guardRes = createNamelessNpc({
  id: "dock-guard",
  name: "Dockside Sentry",
  tier: "fair",
  skills: { fight: 2, notice: 1, athletics: 1 },
});
const lieutenantRes = createSupportingNpc({
  id: "captain-vane",
  name: "Captain Vane",
  skills: { fight: 4, physique: 3, notice: 2, athletics: 1 },
  includeModerateConsequence: true,
});
const gmPoolRes = createGmFatePool(1);

if (
  !isOk(alleyAspectRes) ||
  !isOk(cynereRes) ||
  !isOk(guardRes) ||
  !isOk(lieutenantRes) ||
  !isOk(gmPoolRes)
) {
  process.exit(1);
}

let cynere = cynereRes.value;
const guard = guardRes.value;
const lieutenant = lieutenantRes.value;
let gmPool = gmPoolRes.value;

console.log(`Scene 1 opposition: ${guard.name} (Fair nameless) & ${lieutenant.name} (Supporting)`);

// Cynere attacks using her stunt + free invoke on "Blinding Steam Vents"
const strike = resolveWithEntity(
  {
    action: "attack",
    entity: cynere,
    aspects: [alleyAspectRes.value],
    skillId: "fight",
    roll: [1, 0, 0, 0], // +4 base +1 dice +2 stunt +2 free invoke = +9
    activeStuntIds: ["stunt-dirty-fighting"],
    invokes: [{ kind: "free-invoke", aspectId: "asp-alley-steam" }],
    opposition: {
      kind: "active",
      actorId: lieutenant.id,
      skillId: "fight",
      rating: lieutenant.skills.fight ?? 0,
      roll: [0, 0, 0, 0], // +4 -> 5 shifts
    },
  },
  { catalog: DEFAULT_SKILL_CATALOG },
);

if (isOk(strike)) {
  cynere = strike.value.entity;
  console.log(
    `Cynere's attack total: ${strike.value.resolution.actorTotal} (stunt +${strike.value.stuntBonus}, invoke +${strike.value.invokeBonus})`,
  );
}

// Earlier in the exchange, Cynere took a 4-shift hit: 2-box stress + Mild Consequence
const hitOnCynere = absorbEntityHit(cynere, {
  harmType: "physical",
  shifts: 4,
  stressBoxValue: 2,
  consequences: [
    {
      slotId: "mild",
      aspectId: "conseq-sprained-ankle",
      name: "Sprained Ankle",
    },
  ],
});
if (isOk(hitOnCynere)) {
  cynere = hitOnCynere.value.entity;
  console.log(`Cynere took consequence: "${hitOnCynere.value.createdAspects[0]?.name}"`);
}

// Hostile invoke on Cynere + Captain Vane concedes to escape
if (cynere.fatePoints) {
  const hostile = recordHostileInvoke(cynere.fatePoints, 1);
  if (isOk(hostile)) {
    cynere = { ...cynere, fatePoints: hostile.value.state };
  }
}

const gmConcede = concedeGmConflict(gmPool, {
  npcConsequencesTaken: 1,
  endsScene: true,
});
if (isOk(gmConcede)) {
  gmPool = gmConcede.value.state;
}

// End Scene 1 -> PC receives hostile invoke payout; Scene 2 GM pool gets carry-over
if (cynere.fatePoints) {
  const scene1End = endScene(cynere.fatePoints);
  cynere = { ...cynere, fatePoints: scene1End.state };
  console.log(`End of Scene 1 -> Cynere Fate Points: ${scene1End.state.current}`);
}

const scene2Gm = startGmScene(gmPool, 1);
if (isOk(scene2Gm)) {
  gmPool = scene2Gm.value.state;
  console.log(`Start of Scene 2 -> GM Fate Pool: ${gmPool.current} (used carry-over: ${scene2Gm.value.events[0]?.type})`);
}

// --- Scene 2 & Beyond: Consequence Recovery Lifecycle ---
const mildSlot = cynere.consequences.find((slot) => slot.id === "mild");
if (mildSlot) {
  const difficulty = getRecoveryDifficulty("mild", true); // self-treating (+2) = +4
  const treatRoll = resolveOvercome(
    {
      actorId: cynere.id,
      skillId: "physique",
      rating: cynere.skills.physique ?? 0,
      roll: [1, 1, 0, 0], // +4 total vs +4 difficulty -> Tie (succeed at minor cost)
      opposition: { kind: "passive", rank: difficulty },
    },
    { catalog: DEFAULT_SKILL_CATALOG },
  );

  if (isOk(treatRoll) && treatRoll.value.result !== "fail-or-serious-cost") {
    const recovering = startConsequenceRecovery(mildSlot, "Taped & Splinted Ankle");
    if (isOk(recovering)) {
      console.log(
        `Recovery started (${recovering.value.state.status}): "${recovering.value.state.status === "recovering" ? recovering.value.state.aspect.name : ""}"`,
      );

      // Next session: refresh resets and the mild consequence clears
      if (cynere.fatePoints) {
        const nextSession = startSession(cynere.fatePoints);
        cynere = { ...cynere, fatePoints: nextSession.state };
      }

      const cleared = clearConsequence(recovering.value);
      if (isOk(cleared)) {
        console.log(`New session -> mild consequence slot status: ${cleared.value.state.status}`);
      }
    }
  }
}
