import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import { createBoost } from "../entities/aspects";
import { addEntityBoost, createCharacter } from "../entities/entity";
import {
  concedeGmConflict,
  recordHostileInvoke,
  spendFatePoint,
} from "../entities/fate-points";
import { markStressBox } from "../entities/stress";
import { createSupportingNpc } from "../presets/npcs";
import { createConflict } from "./conflict";
import { createScene } from "./scene";
import {
  advanceToNextSession,
  beginScene,
  createSession,
  deserializeSession,
  finishScene,
  getSessionEntity,
  serializeSession,
  setActivePlay,
  startNewScenario,
  updateSessionEntity,
} from "./session";

describe("session orchestrator", () => {
  test("manages multi-scene Fate Point flow, conflict stress clearing, and JSON round-trip", () => {
    const cynereRes = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { fight: 4, notice: 3, physique: 2 },
    });
    const zirdRes = createCharacter({
      id: "zird",
      name: "Zird",
      skills: { lore: 4, will: 3 },
    });
    const vaneRes = createSupportingNpc({
      id: "vane",
      name: "Captain Vane",
      skills: { fight: 4, physique: 3, notice: 2, athletics: 1 },
    });
    const sceneRes = createScene({ id: "docks", name: "Riverton Docks" });

    expect(
      isOk(cynereRes) && isOk(zirdRes) && isOk(vaneRes) && isOk(sceneRes),
    ).toBe(true);
    if (!isOk(cynereRes) || !isOk(zirdRes) || !isOk(vaneRes) || !isOk(sceneRes))
      return;

    const sessionRes = createSession({
      id: "campaign-1",
      name: "Shadows of Riverton",
      pcs: [cynereRes.value, zirdRes.value],
      npcs: [vaneRes.value],
    });
    expect(isOk(sessionRes)).toBe(true);
    if (!isOk(sessionRes)) return;

    let session = sessionRes.value;
    expect(session.gmPool.current).toBe(2);

    // Begin Scene 1
    const started = beginScene(session, sceneRes.value);
    expect(isOk(started)).toBe(true);
    if (!isOk(started)) return;
    session = started.value.state;
    expect(session.sceneNumber).toBe(1);
    expect(session.currentScene?.name).toBe("Riverton Docks");

    // Start a conflict and record a hostile invoke + GM concession
    const conflictRes = createConflict({
      id: "docks-fight",
      type: "physical",
      participants: [...session.pcs, ...session.npcs],
    });
    expect(isOk(conflictRes)).toBe(true);
    if (!isOk(conflictRes)) return;
    session = setActivePlay(session, {
      kind: "conflict",
      state: conflictRes.value,
    });

    const cynere = getSessionEntity(session, "cynere");
    expect(cynere?.fatePoints).toBeDefined();
    if (!cynere?.fatePoints) return;

    const hostile = recordHostileInvoke(cynere.fatePoints, 1);
    expect(isOk(hostile)).toBe(true);
    if (!isOk(hostile)) return;

    const updatedCynere = updateSessionEntity(session, {
      ...cynere,
      fatePoints: hostile.value.state,
    });
    expect(isOk(updatedCynere)).toBe(true);
    if (!isOk(updatedCynere)) return;
    session = updatedCynere.value;

    const gmConcede = concedeGmConflict(session.gmPool, {
      npcConsequencesTaken: 1,
      endsScene: true,
    });
    expect(isOk(gmConcede)).toBe(true);
    if (!isOk(gmConcede)) return;
    session = { ...session, gmPool: gmConcede.value.state };

    // Finish Scene 1 -> hostile invoke pays out to Cynere, scene/activePlay cleared
    const finished = finishScene(session);
    session = finished.state;
    expect(session.currentScene).toBeUndefined();
    expect(session.activePlay).toBeUndefined();
    expect(getSessionEntity(session, "cynere")?.fatePoints?.current).toBe(4);

    // Begin Scene 2 -> GM pool receives carry-over (2 PCs + 2 carryOver = 4)
    const scene2Res = createScene({ id: "tavern", name: "The Rusty Anchor" });
    expect(isOk(scene2Res)).toBe(true);
    if (!isOk(scene2Res)) return;

    const started2 = beginScene(session, scene2Res.value);
    expect(isOk(started2)).toBe(true);
    if (!isOk(started2)) return;
    session = started2.value.state;
    expect(session.sceneNumber).toBe(2);
    expect(session.gmPool.current).toBe(4);

    // JSON round-trip
    const json = serializeSession(session);
    const restored = deserializeSession(json);
    expect(isOk(restored)).toBe(true);
    if (isOk(restored)) {
      expect(restored.value.id).toBe("campaign-1");
      expect(restored.value.gmPool.current).toBe(4);
    }
  });

  test("advanceToNextSession and startNewScenario reset Fate Point pools appropriately", () => {
    const pcRes = createCharacter({ id: "zird", name: "Zird" });
    expect(isOk(pcRes)).toBe(true);
    if (!isOk(pcRes) || !pcRes.value.fatePoints) return;

    // Spend down to 1 Fate Point
    const spent1 = spendFatePoint(pcRes.value.fatePoints, "invoke");
    expect(isOk(spent1)).toBe(true);
    if (!isOk(spent1)) return;
    const spent2 = spendFatePoint(spent1.value.state, "invoke");
    expect(isOk(spent2)).toBe(true);
    if (!isOk(spent2)) return;

    const sessionRes = createSession({
      id: "s-1",
      name: "Test Session",
      pcs: [{ ...pcRes.value, fatePoints: spent2.value.state }],
    });
    expect(isOk(sessionRes)).toBe(true);
    if (!isOk(sessionRes)) return;

    const nextSess = advanceToNextSession(sessionRes.value);
    expect(nextSess.state.sessionNumber).toBe(2);
    expect(nextSess.state.pcs[0]?.fatePoints?.current).toBe(3);

    const newScen = startNewScenario(nextSess.state);
    expect(newScen.state.sceneNumber).toBe(0);
    expect(newScen.state.pcs[0]?.fatePoints?.current).toBe(3);

    expect(isErr(deserializeSession("{bad json"))).toBe(true);
    expect(isErr(deserializeSession(JSON.stringify({ id: 123 })))).toBe(true);
  });

  test("finishScene clears boosts on PCs and NPCs and clears stress whether ending conflict directly or via setActivePlay", () => {
    const pcRes = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { fight: 4, physique: 2 },
    });
    const npcRes = createSupportingNpc({
      id: "vane",
      name: "Captain Vane",
      skills: { fight: 4, physique: 3, notice: 2, athletics: 1 },
    });
    const sceneRes = createScene({ id: "alley", name: "Back Alley" });
    const pcBoost = createBoost({ id: "b-pc", name: "High Ground" });
    const npcBoost = createBoost({ id: "b-npc", name: "Cornered" });

    if (!isOk(pcRes) || !isOk(npcRes) || !isOk(sceneRes)) {
      throw new Error("Setup failed");
    }

    const pcTrack = pcRes.value.stressTracks.physical;
    const npcTrack = npcRes.value.stressTracks.physical;
    if (!pcTrack || !npcTrack) throw new Error("Missing physical track");

    const pcMarked = markStressBox(pcTrack, 1);
    const npcMarked = markStressBox(npcTrack, 2);
    if (!isOk(pcMarked) || !isOk(npcMarked)) throw new Error("Stress mark failed");

    const stressedPc = addEntityBoost(
      {
        ...pcRes.value,
        stressTracks: { ...pcRes.value.stressTracks, physical: pcMarked.value },
      },
      pcBoost,
    );
    const stressedNpc = addEntityBoost(
      {
        ...npcRes.value,
        stressTracks: { ...npcRes.value.stressTracks, physical: npcMarked.value },
      },
      npcBoost,
    );

    const sessionRes = createSession({
      id: "s-boost-stress",
      name: "Boost & Stress Test",
      pcs: [stressedPc],
      npcs: [stressedNpc],
    });
    if (!isOk(sessionRes)) throw new Error("Session setup failed");

    const conflictRes = createConflict({
      id: "alley-brawl",
      type: "physical",
      participants: [stressedPc, stressedNpc],
    });
    if (!isOk(conflictRes)) throw new Error("Conflict setup failed");

    // Path A: clear activePlay before finishScene -> stress clears immediately
    const began = beginScene(sessionRes.value, sceneRes.value);
    if (!isOk(began)) throw new Error("Begin scene failed");

    let sessionA = setActivePlay(began.value.state, {
      kind: "conflict",
      state: conflictRes.value,
    });
    sessionA = setActivePlay(sessionA, undefined);

    expect(
      getSessionEntity(sessionA, "cynere")?.stressTracks.physical?.boxes.every(
        (b) => !b.checked,
      ),
    ).toBe(true);
    expect(
      getSessionEntity(sessionA, "vane")?.stressTracks.physical?.boxes.every(
        (b) => !b.checked,
      ),
    ).toBe(true);

    const finishedA = finishScene(sessionA).state;
    expect(getSessionEntity(finishedA, "cynere")?.boosts).toEqual([]);
    expect(getSessionEntity(finishedA, "vane")?.boosts).toEqual([]);

    // Path B: call finishScene directly while conflict is active -> fallback clears both stress and boosts
    const sessionB = setActivePlay(began.value.state, {
      kind: "conflict",
      state: conflictRes.value,
    });
    const finishedB = finishScene(sessionB).state;

    expect(getSessionEntity(finishedB, "cynere")?.boosts).toEqual([]);
    expect(getSessionEntity(finishedB, "vane")?.boosts).toEqual([]);
    expect(
      getSessionEntity(finishedB, "cynere")?.stressTracks.physical?.boxes.every(
        (b) => !b.checked,
      ),
    ).toBe(true);
    expect(
      getSessionEntity(finishedB, "vane")?.stressTracks.physical?.boxes.every(
        (b) => !b.checked,
      ),
    ).toBe(true);
  });
});
