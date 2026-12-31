import type { ClaudeRuntime } from '../../storage/claudeStore'

export interface Simulator {
  /** Call after the host is back on the page. */
  resume(): void
  /** Plain JSON: the unit, every control and the test points so far. */
  state(): unknown
}
export function createSimulator(host: HTMLElement, options?: {
  claude?: ClaudeRuntime
  workOrders?: () => { wo: string; client: string }[]
  carried?: unknown
}): Simulator
