/** Units a reading can be taken in, and conversion to the "other" system. */
export const QUANTITIES = {
  pressure: ['psi', 'bar', 'MPa'],
  flow: ['US gpm', 'L/min'],
  temperature: ['°C', '°F'],
  speed: ['rpm'],
  other: [''],
} as const

export type Quantity = keyof typeof QUANTITIES

/** 1 bar = 100 kPa and 1 psi = 6.894757 kPa, both by definition. */
const PSI_PER_BAR = 100 / 6.894757293168
/** 1 US gallon = 3.785411784 L exactly. */
const LITRES_PER_US_GALLON = 3.785411784

const CONVERSIONS: Record<string, { to: string; fn: (v: number) => number }> = {
  psi: { to: 'bar', fn: (v) => v / PSI_PER_BAR },
  bar: { to: 'psi', fn: (v) => v * PSI_PER_BAR },
  MPa: { to: 'psi', fn: (v) => v * 10 * PSI_PER_BAR },
  'US gpm': { to: 'L/min', fn: (v) => v * LITRES_PER_US_GALLON },
  'L/min': { to: 'US gpm', fn: (v) => v / LITRES_PER_US_GALLON },
  '°C': { to: '°F', fn: (v) => (v * 9) / 5 + 32 },
  '°F': { to: '°C', fn: (v) => ((v - 32) * 5) / 9 },
}

export function convert(value: number, unit: string): { value: number; unit: string } | null {
  const c = Object.hasOwn(CONVERSIONS, unit) ? CONVERSIONS[unit] : undefined
  return c ? { value: c.fn(value), unit: c.to } : null
}

/** Whole numbers from 100 up, one decimal from 10, two below that. */
export function formatNumber(value: number): string {
  const size = Math.abs(value)
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2
  return String(Number(value.toFixed(digits)))
}

/** "144.8 bar" for 2100 psi; empty when the unit has no counterpart. */
export function formatConverted(value: number, unit: string): string {
  const c = convert(value, unit)
  return c ? `${formatNumber(c.value)} ${c.unit}` : ''
}

/**
 * Reads what a person typed as a number. A single comma followed by one or two
 * digits is a decimal comma; "2,100" is two thousand one hundred.
 */
export function parseNumber(text: string): number | null {
  let t = text.trim().replace(/\s/g, '')
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replaceAll(',', '')
  else if (/^[+-]?\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.')
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}
