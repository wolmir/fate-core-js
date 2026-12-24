import { describe, expect, test } from "bun:test";
import { isOk } from "../core/result";
import { createCharacter } from "../entities/entity";
import { createFatePointPool, createGmFatePool } from "../entities/fate-points";
import {
  advanceTurn,
  computeTurnOrder,
  concedeNpcInConflict,
  concedePcInConflict,
  createConflict,
  endConflict,
  getCurrentActorId,
  markTakenOut,
} from "./conflict";

describe("conflict", () => {
  test("computes physical turn order using Notice -> Athletics -> Physique", () => {
    const cynere = createCharacter({
      id: "cynere",
      name: "Cynere",
      skills: { notice: 3, athletics: 4 },
    });
    const zird = createCharacter({
      id: "zird",
      name: "Zird",
      skills: { notice: 1 },
    });
    const landon = createCharacter({
      id: "landon",
      name: "Landon",
      skills: { athletics: 3 },
    });
    const og = createCharacter({
      id: "og",
      name: "Og",
      kind: "npc",
      skills: { athletics: 2, physique: 4 },
    });
    if (!isOk(cynere) || !isOk(zird) || !isOk(landon) || !isOk(og)) {
      throw new Error("Setup failed");
    }

    const order = computeTurnOrder(
      [og.value, landon.value, zird.value, cynere.value],
      "physical",
    );
    expect(order).toEqual(["cynere", "zird", "landon", "og"]);
  });

  test("advances turns, skips taken-out/conceded participants, and awards concessions", () => {
    const pc = createCharacter({ id: "pc", name: "Hero", skills: { notice: 2 } });
    const npc = createCharacter({
      id: "npc",
      name: "Villain",
      kind: "npc",
      skills: { notice: 1 },
    });
    const pool = createFatePointPool({ refresh: 3, current: 1 });
    const gmPool = createGmFatePool(1);
    if (!isOk(pc) || !isOk(npc) || !isOk(pool) || !isOk(gmPool)) {
      throw new Error("Setup failed");
    }

    const conflict = createConflict({
      id: "conf-1",
      type: "physical",
      participants: [pc.value, npc.value],
    });
    if (!isOk(conflict)) throw new Error("Setup failed");
    expect(getCurrentActorId(conflict.value)).toBe("pc");

    const turn2 = advanceTurn(conflict.value);
    expect(getCurrentActorId(turn2)).toBe("npc");
    expect(turn2.exchange).toBe(1);

    const turn3 = advanceTurn(turn2);
    expect(getCurrentActorId(turn3)).toBe("pc");
    expect(turn3.exchange).toBe(2);

    const npcConceded = concedeNpcInConflict(turn3, "npc", gmPool.value, {
      npcConsequencesTaken: 2,
      endsScene: true,
    });
    expect(isOk(npcConceded)).toBe(true);
    if (!isOk(npcConceded)) throw new Error("Expected ok");
    expect(npcConceded.value.gmPool.carryOver).toBe(3);

    const pcConceded = concedePcInConflict(
      npcConceded.value.conflict,
      "pc",
      pool.value,
      1,
    );
    expect(isOk(pcConceded)).toBe(true);
    if (isOk(pcConceded)) {
      expect(pcConceded.value.fatePoints.current).toBe(1);
      expect(pcConceded.value.fatePoints.pendingEndOfConflict).toBe(2);
      expect(pcConceded.value.conflict.activeParticipantIds).toEqual([]);
    }

    const takenOut = markTakenOut(turn3, "npc");
    expect(isOk(takenOut)).toBe(true);
    if (isOk(takenOut)) {
      expect(takenOut.value.takenOutIds).toEqual(["npc"]);
    }

    const pcWithEscrow = isOk(pcConceded)
      ? { ...pc.value, fatePoints: pcConceded.value.fatePoints }
      : pc.value;
    const cleared = endConflict([pcWithEscrow, npc.value]);
    expect(cleared).toHaveLength(2);
    expect(cleared[0]?.fatePoints?.current).toBe(3);
    expect(cleared[0]?.fatePoints?.pendingEndOfConflict).toBe(0);
  });
});
