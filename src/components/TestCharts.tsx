import { useEffect, useRef, useState } from 'react'
import { measured, range, show, showRange, stepFlow, type Measure, type TestReport } from '../domain/report'

const CHARTS: { measure: Measure; name: string; unit: string }[] = [
  { measure: 'flow', name: 'Flow', unit: 'gpm' },
  { measure: 'caseFlow', name: 'Case flow', unit: 'gpm' },
  { measure: 'charge', name: 'Charge pressure', unit: 'psi' },
]
const HEIGHT = 210
const EDGE = { left: 44, right: 14, top: 12, bottom: 30 }

type Point = { psi: number; y: number }

/** The flow line stops at the highest load: the cut-off is a setting, not a leak. */
function points(t: TestReport, measure: Measure): Point[] {
  return t.steps
    .filter((s) => s.psi !== null && measured(s, measure) !== null && !(measure === 'flow' && stepFlow(s) === 0))
    .map((s) => ({ psi: s.psi!, y: measured(s, measure)! }))
    .sort((a, b) => a.psi - b.psi)
}

function ticks(low: number, high: number, count: number): number[] {
  const rough = (high - low) / count
  const size = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough)!
  const first = Math.floor(low / step + 1e-9)
  const last = Math.ceil(high / step - 1e-9)
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(6)))
}

function Chart({ tests, chosen, measure, name, unit }: { tests: TestReport[]; chosen: TestReport } & (typeof CHARTS)[number]) {
  const box = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(340)
  const [at, setAt] = useState<number | null>(null)

  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])

  const lines = tests.map((t) => ({ test: t, line: points(t, measure) })).filter((l) => l.line.length)
  if (!lines.length) return null
  const all = lines.flatMap((l) => l.line)
  const lows = Math.min(...all.map((p) => p.y))
  const highs = Math.max(...all.map((p) => p.y))
  // Leakage is read against zero. Flow and charge move a little around a high number, so they are zoomed.
  const room = Math.max((highs - lows) * 0.15, highs * 0.02, 0.5)
  const yTicks = measure === 'caseFlow' ? ticks(0, Math.max(highs, 1), 4) : ticks(Math.max(0, lows - room), highs + room, 4)
  const xTicks = ticks(0, Math.max(...all.map((p) => p.psi)), width < 420 ? 4 : 6)
  const [y0, y1] = [yTicks[0], yTicks.at(-1)!]
  const xEnd = xTicks.at(-1)!
  const x = (psi: number) => EDGE.left + (psi / xEnd) * (width - EDGE.left - EDGE.right)
  const y = (v: number) => HEIGHT - EDGE.bottom - ((v - y0) / (y1 - y0)) * (HEIGHT - EDGE.top - EDGE.bottom)

  const mine = lines.find((l) => l.test === chosen)?.line ?? []
  const others = lines.filter((l) => l.test !== chosen)
  const stops = [...new Set(all.map((p) => p.psi))].sort((a, b) => a - b)
  const stop = at ?? (mine.some((p) => p.psi === 1000) ? 1000 : stops[0])
  const here = mine.find((p) => p.psi === stop)
  const rest = range(others.map((l) => l.line.find((p) => p.psi === stop)?.y ?? null))

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const psi = ((e.clientX - e.currentTarget.getBoundingClientRect().left - EDGE.left) / (width - EDGE.left - EDGE.right)) * xEnd
    setAt(stops.reduce((best, s) => (Math.abs(s - psi) < Math.abs(best - psi) ? s : best)))
  }
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    setAt(stops[Math.min(stops.length - 1, Math.max(0, stops.indexOf(stop) + step))])
  }

  const draw = (line: Point[], className: string, r: number) => (
    <g className={className}>
      <polyline points={line.map((p) => `${x(p.psi)},${y(p.y)}`).join(' ')} />
      {line.map((p, i) => <circle key={i} cx={x(p.psi)} cy={y(p.y)} r={r} />)}
    </g>
  )

  return (
    <figure className="chart">
      <figcaption><h3>{name}, {unit}</h3>
        <p className="meta" aria-live="polite">At {stop} psi: <b>{here ? show(here.y) : 'not read'}</b>{rest && `, others ${showRange(rest)}`}</p>
      </figcaption>
      <svg ref={box} width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" tabIndex={0}
        aria-label={`${name} against load pressure. ${mine.map((p) => `${p.psi} psi: ${show(p.y)} ${unit}`).join(', ')}`}
        onPointerMove={pick} onPointerDown={pick} onKeyDown={key}>
        {yTicks.map((t) => <g key={t}><line className="grid" x1={EDGE.left} x2={width - EDGE.right} y1={y(t)} y2={y(t)} /><text x={EDGE.left - 8} y={y(t) + 4.5} textAnchor="end">{t}</text></g>)}
        {xTicks.filter((t) => t === xEnd || x(xEnd) - x(t) > 80).map((t) => <text key={t} x={x(t)} y={HEIGHT - 8} textAnchor={t === xEnd ? 'end' : 'middle'}>{t}{t === xEnd && ' psi'}</text>)}
        <line className="cursor" x1={x(stop)} x2={x(stop)} y1={EDGE.top} y2={HEIGHT - EDGE.bottom} />
        {others.map((l) => <g key={l.test.id}>{draw(l.line, 'other', 3)}</g>)}
        {draw(mine, 'mine', 4.5)}
      </svg>
    </figure>
  )
}

export function TestCharts({ tests, chosen }: { tests: TestReport[]; chosen: TestReport }) {
  return (
    <>
      <p className="key"><span className="swatch mine" />{chosen.client || 'This test'}{tests.length > 1 && <><span className="swatch" />Other tests of this type</>}</p>
      <div className="charts">{CHARTS.map((c) => <Chart key={c.measure} tests={tests} chosen={chosen} {...c} />)}</div>
    </>
  )
}
