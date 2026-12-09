import { describe, expect, test } from "bun:test";
import { isOk } from "../core/result";
import { createAspect } from "../entities/aspects";
import { createContest, resolveContestExchange } from "./contest";

describe("contest", () => {
  test("tracks victories, ties causing twists, succeed-with-style (+2), and winning at 3", () => {
    const created = createContest({
      id: "chase-1",
      sideIds: ["cynere", "teran"],
    });
    if (!isOk(created)) throw new Error("Setup failed");

    // Exchange 1: Teran wins (+1)
    const ex1 = resolveContestExchange(created.value, [
      { sideId: "cynere", total: 1 },
      { sideId: "teran", total: 3 },
    ]);
    if (!isOk(ex1)) throw new Error("Expected ok");
    expect(ex1.value.outcome).toEqual({
      kind: "victory",
      winnerSideId: "teran",
      victoriesAwarded: 1,
      contestWon: false,
    });

    // Exchange 2: Tie causes a twist, 0 victories
    const twist = createAspect({
      id: "twist-1",
      name: "Magical Distortions",
      kind: "situation",
    });
    if (!isOk(twist)) throw new Error("Setup failed");

    const ex2 = resolveContestExchange(
      ex1.value.contest,
      [
        { sideId: "cynere", total: 3 },
        { sideId: "teran", total: 3 },
      ],
      twist.value,
    );
    if (!isOk(ex2)) throw new Error("Expected ok");
    expect(ex2.value.outcome.kind).toBe("tie-twist");
    expect(ex2.value.contest.twistAspects).toHaveLength(1);

    // Exchange 3: Cynere succeeds with style (+2)
    const ex3 = resolveContestExchange(ex2.value.contest, [
      { sideId: "cynere", total: 6, isSucceedWithStyle: true },
      { sideId: "teran", total: 2 },
    ]);
    if (!isOk(ex3)) throw new Error("Expected ok");
    expect(ex3.value.contest.sides["cynere"]).toBe(2);

    // Exchange 4: Cynere wins again (+1 -> 3 victories, wins contest)
    const ex4 = resolveContestExchange(ex3.value.contest, [
      { sideId: "cynere", total: 4 },
      { sideId: "teran", total: 3 },
    ]);
    if (!isOk(ex4)) throw new Error("Expected ok");
    expect(ex4.value.contest.winnerId).toBe("cynere");
  });
});
