import type { Unit } from './units'

export class Bench {
  constructor(unit: Unit)
  /** Panel controls. */
  c: { power: boolean; vfd: boolean; speed: number; dir: 'CW' | 'CCW'; clOn: boolean; clP: number; deHose: boolean; pil: { on: boolean; p: number }[] }
  /** Readings by bench wire label, in psi, US gpm, rpm and lb-ft. */
  r: Record<string, number>
  /** -1 (full B) to 1 (full A). */
  stroke: number
  alarms: { id: string; tx: string }[]
  step(seconds: number): void
}
export function viscosity(fahrenheit: number, grade?: 32 | 46): number
