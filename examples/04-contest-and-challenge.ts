import {
  combineSkills,
  computeRollTotal,
  createAspect,
  createChallenge,
  createCharacter,
  createContest,
  DEFAULT_SKILL_CATALOG,
  isChallengeComplete,
  isOk,
  resolveChallengeGoal,
  resolveContestExchange,
  resolveOvercome,
} from "fate-core-js";

// --- Part 1: Contest (Rooftop Chase) ---
const contestRes = createContest({
  id: "rooftop-chase",
  sideIds: ["cynere", "courier"],
  targetVictories: 3,
});

if (isOk(contestRes)) {
  let contest = contestRes.value;

  // Exchange 1: Tie -> introduces a twist aspect
  const twist = createAspect({
    id: "twist-rain",
    name: "Sudden Downpour on Slick Tiles",
    kind: "situation",
    freeInvokes: 1,
  });

  const ex1 = resolveContestExchange(
    contest,
    [
      { sideId: "cynere", total: 4 },
      { sideId: "courier", total: 4 },
    ],
    isOk(twist) ? twist.value : undefined,
  );
  if (isOk(ex1)) {
    contest = ex1.value.contest;
    console.log("Contest Exchange 1:", ex1.value.outcome);
  }

  // Exchange 2: Cynere succeeds with style (+2 victories)
  const ex2 = resolveContestExchange(contest, [
    { sideId: "cynere", total: 6, isSucceedWithStyle: true },
    { sideId: "courier", total: 3 },
  ]);
  if (isOk(ex2)) {
    contest = ex2.value.contest;
    console.log("Contest Exchange 2:", ex2.value.outcome);
  }

  // Exchange 3: Cynere wins final victory
  const ex3 = resolveContestExchange(contest, [
    { sideId: "cynere", total: 5 },
    { sideId: "courier", total: 4 },
  ]);
  if (isOk(ex3)) {
    contest = ex3.value.contest;
    console.log("Contest Exchange 3:", ex3.value.outcome);
    console.log("Contest Winner:", contest.winnerId);
  }
}

// --- Part 2: Challenge with Teamwork (Escaping the Sinking Vault) ---
const zirdRes = createCharacter({
  id: "zird",
  name: "Zird",
  skills: { lore: 4, burglary: 1, athletics: 2 },
});
const landonRes = createCharacter({
  id: "landon",
  name: "Landon",
  skills: { athletics: 4, physique: 3, burglary: 2 },
});

const challengeRes = createChallenge({
  id: "sinking-vault",
  name: "Escape the Sinking Vault",
  goals: [
    {
      id: "goal-lock",
      description: "Crack the ancient floodgate mechanism",
      skillId: "burglary",
      oppositionRank: 3,
    },
    {
      id: "goal-gate",
      description: "Heave open the rusted iron gate",
      skillId: "physique",
      oppositionRank: 3,
    },
  ],
});

if (isOk(zirdRes) && isOk(landonRes) && isOk(challengeRes)) {
  let challenge = challengeRes.value;

  // Combine Burglary: Landon (+2) leads, Zird (+1) adds +1 teamwork bonus => +3
  const teamBurglary = combineSkills(
    [zirdRes.value, landonRes.value],
    "burglary",
    DEFAULT_SKILL_CATALOG,
  );

  if (isOk(teamBurglary)) {
    const roll = [1, 1, 1, 0] as const; // +3 on dice -> +6 total vs +3
    const lockOvercome = resolveOvercome(
      {
        actorId: teamBurglary.value.leadEntityId,
        skillId: "burglary",
        rating: teamBurglary.value.effectiveRating,
        roll,
        opposition: { kind: "passive", rank: 3 },
        boostId: "boost-momentum",
        boostName: "Floodgate Wide Open",
      },
      { catalog: DEFAULT_SKILL_CATALOG },
    );

    if (isOk(lockOvercome)) {
      const updated = resolveChallengeGoal(challenge, "goal-lock", lockOvercome.value);
      if (isOk(updated)) {
        challenge = updated.value;
        console.log(
          `Goal 1 resolved (${lockOvercome.value.result}), total ${computeRollTotal(teamBurglary.value.effectiveRating, roll)}`,
        );
      }
    }
  }

  // Goal 2: Landon heaves the gate open with Physique (+3)
  const gateOvercome = resolveOvercome(
    {
      actorId: landonRes.value.id,
      skillId: "physique",
      rating: landonRes.value.skills.physique ?? 0,
      roll: [1, 0, 0, 0], // +4 total vs +3
      opposition: { kind: "passive", rank: 3 },
    },
    { catalog: DEFAULT_SKILL_CATALOG },
  );

  if (isOk(gateOvercome)) {
    const updated = resolveChallengeGoal(challenge, "goal-gate", gateOvercome.value);
    if (isOk(updated)) {
      challenge = updated.value;
      console.log(`Goal 2 resolved (${gateOvercome.value.result})`);
    }
  }

  console.log("Challenge complete?", isChallengeComplete(challenge));
  console.log(
    "Boosts earned during challenge:",
    challenge.availableBoosts.map((b) => b.name),
  );
}
