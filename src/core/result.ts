/** Typed domain rule violation returned inside an error `Result`. */
export interface DomainError<Code extends string = string> {
  readonly code: Code;
  readonly message: string;
}

/** Discriminated union representing either a success `value` or a typed `DomainError`. */
export type Result<T, E extends DomainError = DomainError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** Constructs a successful `Result`. */
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** Constructs a failed `Result` containing a `DomainError`. */
export function err<E extends DomainError>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Type guard narrowing a `Result` to its success branch. */
export function isOk<T, E extends DomainError>(
  result: Result<T, E>,
): result is { readonly ok: true; readonly value: T } {
  return result.ok;
}

/** Type guard narrowing a `Result` to its error branch. */
export function isErr<T, E extends DomainError>(
  result: Result<T, E>,
): result is { readonly ok: false; readonly error: E } {
  return !result.ok;
}

/** Transforms the `value` of a successful `Result`, passing errors through unchanged. */
export function mapResult<T, U, E extends DomainError>(
  result: Result<T, E>,
  fn: (value: T) => U,
): Result<U, E> {
  return result.ok ? ok(fn(result.value)) : result;
}
