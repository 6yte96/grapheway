/**
 * The two failures the demo owns. Everything else is a bug and must not be
 * dressed up as a normal response.
 */

/** The target fetched no page: a named 502, never a 200 graph of nothing. */
export class EmptyProbeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmptyProbeError";
  }
}

/**
 * Fail-closed 503: budget exhausted, a deadline hit, the demo disabled, or
 * the state store failed. Always carries a `retry-after` in seconds.
 */
export class DemoUnavailableError extends Error {
  readonly retryAfter: number;

  constructor(message: string, retryAfter: number) {
    super(message);
    this.name = "DemoUnavailableError";
    this.retryAfter = Math.max(1, Math.ceil(retryAfter));
  }
}
