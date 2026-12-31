import type { Component } from '../domain/job'

/** Circuit symbols to ISO 1219-1. Pumps and motors have a double line for the shaft. */
const SHAPES: Record<Component, React.ReactNode> = {
  pump: <><circle cx="27" cy="24" r="14" /><path d="M27 2v8M27 38v8M3 21.5h10.3M3 26.5h10.3" /><path className="solid" d="M27 10l6 9H21z" /></>,
  motor: <><circle cx="27" cy="24" r="14" /><path d="M27 2v8M27 38v8M3 21.5h10.3M3 26.5h10.3" /><path className="solid" d="M27 20l6-9H21z" /></>,
  cylinder: <><path d="M4 14h30v18H4zM15 14v18M15 20h31v6H15M8 32v9M30 32v9" /></>,
  valve: <><path d="M9 15h30v18H9zM19 15v18M29 15v18M2 19h7v10H2zM2 29l7-10M39 19h7v10h-7zM39 19l7 10M14 33V21M22 15v4M26 15v4M22 33v-4M26 33v-4M31 32l6-16M31 16l6 16M22 33v7M26 33v7M22 15V8M26 15V8" strokeWidth="1.7" /><path className="solid" d="M14 15l3 7h-6z" /></>,
  hose: <><path d="M9 16c0 24 30 24 30 0" /><circle className="solid" cx="9" cy="14" r="4" /><circle className="solid" cx="39" cy="14" r="4" /></>,
  filter: <><path d="M24 7l17 17-17 17L7 24zM24 1v6M24 41v6" /><path strokeDasharray="4 4" d="M8 24h32" /></>,
  electrical: <><path d="M10 13h28v22H10zM10 35l28-22M2 24h8M38 24h8" /></>,
  other: <><path d="M7 20v20h34V20M24 4v28" /></>,
}

export function Symbol({ of }: { of: Component }) {
  return <svg className="symbol" viewBox="0 0 48 48" aria-hidden="true">{SHAPES[of]}</svg>
}
