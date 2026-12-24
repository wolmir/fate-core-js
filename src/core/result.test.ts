import { describe, expect, test } from "bun:test";
import { err, isErr, isOk, map, mapResult, ok, type DomainError } from "./result";

describe("result", () => {
  test("ok and err constructors with type guards", () => {
    const success = ok(42);
    expect(isOk(success)).toBe(true);
    expect(isErr(success)).toBe(false);
    if (isOk(success)) {
      expect(success.value).toBe(42);
    }

    const failure = err<DomainError<"TEST_ERROR">>({
      code: "TEST_ERROR",
      message: "Something failed",
    });
    expect(isOk(failure)).toBe(false);
    expect(isErr(failure)).toBe(true);
    if (isErr(failure)) {
      expect(failure.error.code).toBe("TEST_ERROR");
      expect(failure.error.message).toBe("Something failed");
    }
  });

  test("mapResult transforms ok values and preserves errors", () => {
    const mappedOk = mapResult(ok(3), (n) => n * 2);
    expect(mappedOk).toEqual(ok(6));

    const failure = err({ code: "ERR", message: "nope" });
    const mappedErr = mapResult(failure, (n: number) => n * 2);
    expect(mappedErr).toEqual(failure);
  });

  test("map transforms ok values and preserves errors", () => {
    const mappedOk = map(
      (n: number) => n * 2,
      ok(3)
    );
    expect(mappedOk).toEqual(ok(6));

    const failure = err({ code: "ERR", message: "nope" });
    const mappedErr = map(
      (n: number) => n * 2,
      failure
    );
    expect(mappedErr).toEqual(failure);
  });
});
