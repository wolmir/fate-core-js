import { describe, expect, test } from "bun:test";
import { classifyOutcome } from "./outcomes";

describe("outcomes", () => {
  test("classifies shifts into Fate Core's four outcomes", () => {
    expect(classifyOutcome(-3)).toBe("fail");
    expect(classifyOutcome(-1)).toBe("fail");
    expect(classifyOutcome(0)).toBe("tie");
    expect(classifyOutcome(1)).toBe("succeed");
    expect(classifyOutcome(2)).toBe("succeed");
    expect(classifyOutcome(3)).toBe("succeed-with-style");
    expect(classifyOutcome(6)).toBe("succeed-with-style");
  });
});
