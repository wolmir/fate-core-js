import { describe, expect, test } from "bun:test";
import { isErr, isOk } from "../core/result";
import {
  absorbHit,
  canAbsorbHit,
  clearConsequence,
  createDefaultConsequenceSlots,
  getRecoveryDifficulty,
  startConsequenceRecovery,
  takeConsequence,
} from "./consequences";
import { createStressTrack } from "./stress";

describe("consequences", () => {
  test("creates standard slots plus restricted mild slots at Superb (+5+)", () => {
    const standard = createDefaultConsequenceSlots({
      physicalSkillRating: 3,
      mentalSkillRating: 2,
    });
    expect(standard.map((s) => s.id)).toEqual(["mild", "moderate", "severe"]);

    const superb = createDefaultConsequenceSlots({
      physicalSkillRating: 5,
      mentalSkillRating: 5,
    });
    expect(superb.map((s) => s.id)).toEqual([
      "mild",
      "moderate",
      "severe",
      "mild-physical",
      "mild-mental",
    ]);
  });

  test("takeConsequence creates an aspect with 1 free invoke and enforces harm restriction", () => {
    const slots = createDefaultConsequenceSlots({ physicalSkillRating: 5 });
    const physicalMild = slots.find((s) => s.id === "mild-physical");
    if (!physicalMild) throw new Error("Missing mild-physical");

    const wrongHarm = takeConsequence(physicalMild, {
      aspectId: "con-1",
      name: "Shaken",
      harmType: "mental",
    });
    expect(isErr(wrongHarm)).toBe(true);
    if (isErr(wrongHarm)) {
      expect(wrongHarm.error.code).toBe("SLOT_RESTRICTED_HARM_TYPE");
    }

    const taken = takeConsequence(physicalMild, {
      aspectId: "con-2",
      name: "Black Eye",
      harmType: "physical",
      attachedTo: "landon",
    });
    expect(isOk(taken)).toBe(true);
    if (!isOk(taken)) throw new Error("Expected ok");
    expect(taken.value.state.status).toBe("active");
    if (taken.value.state.status === "active") {
      expect(taken.value.state.aspect.kind).toBe("consequence");
      expect(taken.value.state.aspect.freeInvokes).toBe(1);
    }

    const recovering = startConsequenceRecovery(taken.value, "Healing Bruise");
    expect(isOk(recovering)).toBe(true);
    if (!isOk(recovering)) throw new Error("Expected ok");
    expect(recovering.value.state.status).toBe("recovering");
    if (recovering.value.state.status === "recovering") {
      expect(recovering.value.state.aspect.name).toBe("Healing Bruise");
    }

    const cleared = clearConsequence(recovering.value);
    expect(isOk(cleared)).toBe(true);
    if (isOk(cleared)) {
      expect(cleared.value.state.status).toBe("empty");
    }
  });

  test("getRecoveryDifficulty adds +2 when self-treating", () => {
    expect(getRecoveryDifficulty("mild")).toBe(2);
    expect(getRecoveryDifficulty("moderate")).toBe(4);
    expect(getRecoveryDifficulty("severe")).toBe(6);
    expect(getRecoveryDifficulty("severe", true)).toBe(8);
  });

  test("absorbHit combines consequences and one stress box, and canAbsorbHit detects Taken Out", () => {
    const trackResult = createStressTrack("physical", 2);
    if (!isOk(trackResult)) throw new Error("Expected ok");
    const slots = createDefaultConsequenceSlots();

    // Cynere takes a 6-shift hit using Moderate (4) + 2-point stress box
    const absorbed = absorbHit({
      track: trackResult.value,
      slots,
      harmType: "physical",
      shifts: 6,
      attachedTo: "cynere",
      stressBoxValue: 2,
      consequences: [
        { slotId: "moderate", aspectId: "con-mod", name: "Deep Cut" },
      ],
    });
    expect(isOk(absorbed)).toBe(true);
    if (!isOk(absorbed)) throw new Error("Expected ok");
    expect(absorbed.value.absorbed).toBe(6);
    expect(absorbed.value.createdAspects).toHaveLength(1);
    expect(absorbed.value.track.boxes[1]?.checked).toBe(true);

    // Remaining: 1-shift box + mild (2) + severe (6) = max 9 shifts
    expect(
      canAbsorbHit(absorbed.value.track, absorbed.value.slots, 9, "physical"),
    ).toBe(true);
    expect(
      canAbsorbHit(absorbed.value.track, absorbed.value.slots, 10, "physical"),
    ).toBe(false);

    const tooLittle = absorbHit({
      track: trackResult.value,
      slots,
      harmType: "physical",
      shifts: 5,
      stressBoxValue: 2,
    });
    expect(isErr(tooLittle)).toBe(true);
    if (isErr(tooLittle)) {
      expect(tooLittle.error.code).toBe("INSUFFICIENT_ABSORPTION");
    }
  });
});
