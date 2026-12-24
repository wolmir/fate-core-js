/** Typed domain rule violation returned inside an error `Result`. */
export interface DomainError<Code extends string = string> {
  readonly code: Code;
  readonly message: string;
}

export type Ok<T> = {
  readonly ok: true;
  readonly value: T;
};

export type Error<E extends DomainError> = {
  readonly ok: false;
  readonly error: E;
};

/** Discriminated union representing either a success `value` or a typed `DomainError`. */
export type Result<T, E extends DomainError = DomainError> =
  | Ok<T>
  | Error<E>;

/** Constructs a successful `Result`. */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

/** Constructs a failed `Result` containing a `DomainError`. */
export function err<E extends DomainError>(error: E): Error<E> {
  return { ok: false, error };
}

/** Type guard narrowing a `Result` to its success branch. */
export function isOk<T, E extends DomainError>(
  result: Result<T, E>,
): result is Ok<T>{
  return result.ok;
}

/** Type guard narrowing a `Result` to its error branch. */
export function isErr<T, E extends DomainError>(
  result: Result<T, E>,
): result is Error<E>{
  return !result.ok;
}

/** Transforms the `value` of a successful `Result`, passing errors through unchanged. */
export function mapResult<T, U, E extends DomainError>(
  result: Result<T, E>,
  fn: (value: T) => U,
): Result<U, E> {
  return result.ok ? ok(fn(result.value)) : result;
}

/** Transforms the `value` of a successful `Result`, passing errors through unchanged. */
export function map<T, U, E extends DomainError>(
  fn: (value: T) => U,
  result: Result<T, E>,
): Result<U, E> {
  return result.ok ? ok(fn(result.value)) : result;
}
