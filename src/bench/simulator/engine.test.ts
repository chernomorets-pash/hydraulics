import { expect, it } from 'vitest'
import { Bench, viscosity } from './engine'
import { DANFOSS } from './units'

function series90() {
  const b = new Bench(DANFOSS[0])
  b.c.power = b.c.vfd = true
  b.c.clOn = true
  b.c.speed = 1800
  // The unit faces the bench motor, so this is the right way round for the pump.
  b.c.dir = 'CCW'
  return b
}
const run = (b: Bench, seconds: number) => { for (let t = 0; t < seconds; t += 0.02) b.step(0.02) }

it('strokes the Series 90 from either pilot, in opposite directions', () => {
  const b = series90()
  run(b, 8)
  expect(Math.abs(b.stroke)).toBeLessThan(0.02)
  b.c.pil[0] = { on: true, p: 160 }
  run(b, 6)
  const one = b.stroke
  expect(Math.abs(one)).toBeGreaterThan(0.95)
  b.c.pil[0].on = false
  b.c.pil[1] = { on: true, p: 160 }
  run(b, 8)
  expect(Math.sign(b.stroke)).toBe(-Math.sign(one))
})

it('thins the oil as it warms', () => {
  expect(viscosity(100)).toBeGreaterThan(viscosity(160))
})
