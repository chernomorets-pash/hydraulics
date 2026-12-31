import type { Job } from '../domain/job'
import type { Simulator } from './simulator/app'

/** One simulator for the whole visit, so a test survives a look at the work orders. */
let sim: Simulator | undefined
let host: HTMLElement | undefined
let carried: unknown
let openJobs: Job[] = []

export const carryBench = (state: unknown) => { carried = state }
export const benchState = () => sim?.state() ?? carried
export const setBenchJobs = (jobs: Job[]) => { openJobs = jobs }

export async function showBench(place: HTMLElement): Promise<void> {
  const { createSimulator } = await import('./simulator/app')
  if (!place.isConnected) return
  if (sim && host) {
    place.append(host)
    sim.resume()
    return
  }
  host = document.createElement('div')
  place.append(host)
  sim = createSimulator(host, {
    claude: window.claude,
    carried,
    workOrders: () => openJobs.filter((j) => j.woNumber).map((j) => ({ wo: j.woNumber, client: j.client })),
  })
}
