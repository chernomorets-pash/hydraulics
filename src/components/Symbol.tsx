import type { Component } from '../domain/job'

/** Simplified ISO 1219-style circuit symbols, the way they look on a schematic. */
const SHAPES: Record<Component, React.ReactNode> = {
  pump: <><circle cx="24" cy="24" r="14" /><path d="M24 2v8M24 38v8M38 24h8" /><path className="solid" d="M24 10l6 9H18z" /></>,
  motor: <><circle cx="24" cy="24" r="14" /><path d="M24 2v8M24 38v8M38 24h8" /><path className="solid" d="M24 20l6-9H18z" /></>,
  cylinder: <><path d="M4 15h30v18H4zM16 15v18M16 24h29M8 33v8M30 33v8" /></>,
  valve: <><path d="M4 15h40v18H4zM24 15v18M10 33V15M18 15v18M30 33v-6M27 27h6M38 15v6M35 21h6M10 41v-8M18 41v-8" /><path className="solid" d="M10 15l3 6H7zM18 33l3-6h-6z" /></>,
  hose: <><path d="M9 16c0 24 30 24 30 0" /><circle className="solid" cx="9" cy="14" r="4" /><circle className="solid" cx="39" cy="14" r="4" /></>,
  filter: <><path d="M24 7l17 17-17 17L7 24zM24 1v6M24 41v6" /><path strokeDasharray="4 4" d="M8 24h32" /></>,
  electrical: <><path d="M10 13h28v22H10zM10 35l28-22M2 24h8M38 24h8" /></>,
  other: <><path d="M7 20v20h34V20M24 4v28" /></>,
}

export function Symbol({ of }: { of: Component }) {
  return <svg className="symbol" viewBox="0 0 48 48" aria-hidden="true">{SHAPES[of]}</svg>
}
