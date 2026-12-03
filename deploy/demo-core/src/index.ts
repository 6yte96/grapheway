/**
 * Public surface of the host-agnostic hosted demo.
 *
 * Entries import only from here. Tests import `demoCacheKey` to inspect the
 * serialized snapshot and `DEFAULT_BUDGET` to pin the ADR-003 values.
 */

export { createHostedDemo, demoCacheKey, demoNegativeKey } from "./handler.ts";
export {
  adjustPages,
  consumeRate,
  dayWindow,
  DEFAULT_BUDGET,
  reserveCrawl,
  resolveBudget,
} from "./budget.ts";
export type { ResolvedBudget, StoreCall } from "./budget.ts";
export { DemoUnavailableError, EmptyProbeError } from "./errors.ts";
export { isSafeUrl } from "./ssrf.ts";
export { createMemoryStore } from "./store.ts";
export type { MemoryStore } from "./store.ts";
export type {
  DemoAdapter,
  DemoBudget,
  DemoStore,
  HostedDemo,
  MaybePromise,
  ProbeSnapshot,
} from "./types.ts";
