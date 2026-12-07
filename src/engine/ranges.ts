import type { Card } from './cards'
import { handClassOf, RANK_CHARS } from './cards'
import { HAND_EQUITY, HAND_RANKING } from './rankings'

export interface WeightedCombo {
  a: Card
  b: Card
  w: number
}

/** Preflop range as hand-class -> weight (0..1). */
export type Range = Map<string, number>

export const TOTAL_COMBOS = 1326

export function comboCount(cls: string): number {
  if (cls.length === 2) return 6
  return cls.endsWith('s') ? 4 : 12
}

const START = new Map<string, number>()
{
  let acc = 0
  for (const c of HAND_RANKING) {
    START.set(c, acc)
    acc += comboCount(c)
  }
}

/**
 * The order in which hands enter a RANGE. Raw equity against a random hand undervalues suited and connected hands
 * (they make flushes and straights and are easy to play), so they get a bonus; disconnected offsuit hands get less.
 * This is used for "which hands do I play" (opening, defending, the AI, the coach), while the plain strength
 * percentile ("A2o is in the top 32%") stays equity-based.
 */
function playScore(cls: string): number {
  const eq = HAND_EQUITY[cls]!
  if (cls.length === 2) return eq
  const hi = RANK_CHARS.indexOf(cls[0]!)
  const lo = RANK_CHARS.indexOf(cls[1]!)
  const suited = cls[2] === 's'
  const gap = hi - lo - 1
  const conn = gap === 0 ? 0.016 : gap === 1 ? 0.011 : gap === 2 ? 0.005 : 0
  const lowCards = hi <= 9 ? 1 : 0.6
  return eq + (suited ? 0.026 : 0) + conn * (suited ? 1 : 0.55) * lowCards
}
export const RANGE_ORDER: string[] = [...HAND_RANKING].sort((a, b) => playScore(b) - playScore(a))
const RSTART = new Map<string, number>()
{
  let acc = 0
  for (const c of RANGE_ORDER) {
    RSTART.set(c, acc)
    acc += comboCount(c)
  }
}
/** Where a hand sits in the range-entry order (0 = first hand in every range). */
export function rangePercentile(a: Card, b: Card): number {
  const cls = handClassOf(a, b)
  return ((RSTART.get(cls)! + comboCount(cls) / 2) / TOTAL_COMBOS) * 100
}
export function rangeStartPct(cls: string): number {
  return ((RSTART.get(cls) ?? 0) / TOTAL_COMBOS) * 100
}

/** Percentile (0 = best, 100 = worst) of a hand by preflop strength (equity vs random). */
export function handPercentile(a: Card, b: Card): number {
  const cls = handClassOf(a, b)
  return ((START.get(cls)! + comboCount(cls) / 2) / TOTAL_COMBOS) * 100
}

/** Where a hand class starts in the strength ranking, as a percent of all 1,326 combos (0 = best). */
export function classStartPct(cls: string): number {
  return ((START.get(cls) ?? 0) / TOTAL_COMBOS) * 100
}

/** Cumulative percent of all hands that are this class or stronger ("AA is the top 0.5%"). */
export function classEndPct(cls: string): number {
  return (((START.get(cls) ?? 0) + comboCount(cls)) / TOTAL_COMBOS) * 100
}

/** The weakest hand class that is still inside the top `pct` percent of hands. */
export function classAtPct(pct: number): string {
  let last = HAND_RANKING[0]!
  for (const cls of HAND_RANKING) {
    if (classStartPct(cls) < pct) last = cls
    else break
  }
  return last
}

/** Hands between two percentiles of the range-entry order (e.g. 0..15 = the first 15% of hands to enter a range). */
export function rangeBand(loPct: number, hiPct: number): Range {
  const r: Range = new Map()
  for (const cls of RANGE_ORDER) {
    const n = comboCount(cls)
    const st = (RSTART.get(cls)! / TOTAL_COMBOS) * 100
    const e = st + (n / TOTAL_COMBOS) * 100
    const overlap = Math.max(0, Math.min(e, hiPct) - Math.max(st, loPct))
    if (overlap > 0) r.set(cls, overlap / (e - st))
  }
  return r
}

export function topPercentRange(pct: number): Range {
  return rangeBand(0, pct)
}

const comboCache = new Map<string, [Card, Card][]>()

export function classCombos(cls: string): [Card, Card][] {
  const hit = comboCache.get(cls)
  if (hit) return hit
  const r1 = RANK_CHARS.indexOf(cls[0]!)
  const r2 = RANK_CHARS.indexOf(cls[1]!)
  const out: [Card, Card][] = []
  if (cls.length === 2) {
    for (let s1 = 0; s1 < 4; s1++) for (let s2 = s1 + 1; s2 < 4; s2++) out.push([s1 * 13 + r1, s2 * 13 + r2])
  } else if (cls.endsWith('s')) {
    for (let s = 0; s < 4; s++) out.push([s * 13 + r1, s * 13 + r2])
  } else {
    for (let s1 = 0; s1 < 4; s1++) for (let s2 = 0; s2 < 4; s2++) if (s1 !== s2) out.push([s1 * 13 + r1, s2 * 13 + r2])
  }
  comboCache.set(cls, out)
  return out
}

export function rangeToCombos(r: Range): WeightedCombo[] {
  const out: WeightedCombo[] = []
  for (const [cls, w] of r) {
    if (w <= 0) continue
    for (const [a, b] of classCombos(cls)) out.push({ a, b, w })
  }
  return out
}

export function rangeSize(r: Range): number {
  let n = 0
  for (const [cls, w] of r) n += w * comboCount(cls)
  return (n / TOTAL_COMBOS) * 100
}

// Approximate heads-up push/fold ranges (% of hands) by effective stack in bb.
// These are rough interpolations of commonly published Nash charts, NOT exact solver output.
const PUSH_TABLE: [number, number][] = [
  [2, 100],
  [3, 100],
  [5, 94],
  [7, 78],
  [10, 58],
  [12, 50],
  [15, 42],
  [20, 32],
  [25, 26],
]
const CALL_TABLE: [number, number][] = [
  [2, 98],
  [3, 92],
  [5, 72],
  [7, 52],
  [10, 40],
  [12, 36],
  [15, 32],
  [20, 27],
  [25, 23],
]

function interp(table: [number, number][], x: number): number {
  if (x <= table[0]![0]) return table[0]![1]
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i]!
    const [x0, y0] = table[i - 1]!
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return table[table.length - 1]![1]
}

export function pushPct(effBB: number): number {
  return interp(PUSH_TABLE, effBB)
}

export function callShovePct(effBB: number): number {
  return interp(CALL_TABLE, effBB)
}
