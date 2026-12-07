// Where does a starting hand sit, and how can you work that out yourself?
import type { Rng } from './cards'
import { equityVsCombos } from './equity'
import { HAND_EQUITY, HAND_RANKING } from './rankings'
import { classCombos, classEndPct, classStartPct, comboCount, rangeToCombos, topPercentRange } from './ranges'

const RANKS = 'AKQJT98765432'
const VALUE: Record<string, number> = { A: 14, K: 13, Q: 12, J: 11, T: 10, 9: 9, 8: 8, 7: 7, 6: 6, 5: 5, 4: 4, 3: 3, 2: 2 }

/** "a2o", "A2O", "77", "ak s" → "A2o", "77", "AKs". Returns null when it is not a starting-hand class. */
export function normalizeClass(input: string): string | null {
  const t = input.replace(/\s+/g, '').toUpperCase()
  if (t.length < 2 || t.length > 3) return null
  const a = t[0]!
  const b = t[1]!
  if (!RANKS.includes(a) || !RANKS.includes(b)) return null
  if (a === b) return t.length === 2 ? a + b : null
  const hi = RANKS.indexOf(a) < RANKS.indexOf(b) ? a : b
  const lo = hi === a ? b : a
  const suit = t[2]
  if (suit === 'S' || suit === 'O') return hi + lo + suit.toLowerCase()
  return null
}

export interface Neighbour {
  cls: string
  equity: number
  combos: number
  endPct: number
  current: boolean
}

export interface Estimate {
  value: number
  formula: string
  steps: string[]
  /** typical error of this rule of thumb across all 169 hands, in equity points */
  typicalError: number
}

export interface Exploration {
  cls: string
  combos: number
  rank: number // 1..169
  stronger: { pairs: number; suited: number; offsuit: number; total: number }
  strongerPct: number // share of all hands that are strictly better
  startPct: number
  endPct: number
  equity: number // vs a random hand (exact table)
  estimate: Estimate
  neighbours: Neighbour[]
}

/** Rule of thumb for equity against a random hand, doable in your head. */
export function estimateEquity(cls: string): Estimate {
  if (cls.length === 2) {
    const r = VALUE[cls[0]!]!
    const v = 50 + 3 * (r - 2)
    return {
      value: v,
      formula: 'Pairs: 50% + 3 points for every rank above a deuce',
      steps: [`rank value of ${cls[0]} = ${r}`, `50 + 3 × (${r} − 2) = ${v}%`],
      typicalError: 1,
    }
  }
  const hi = VALUE[cls[0]!]!
  const lo = VALUE[cls[1]!]!
  const suited = cls.endsWith('s') ? 3 : 0
  const ace = hi === 14 ? 3 : 0
  const near = hi - lo <= 2 ? 1 : 0
  const v = 20 + 2 * hi + lo + suited + ace + near
  const steps = [
    `high card ${cls[0]} = ${hi}, low card ${cls[1]} = ${lo}`,
    `20 + 2 × ${hi} + ${lo} = ${20 + 2 * hi + lo}`,
    `+3 if suited: ${suited ? '+3 (suited)' : '+0 (offsuit)'}`,
    `+3 if the high card is an ace: ${ace ? '+3 (ace)' : '+0'}`,
    `+1 if the cards are within two ranks of each other: ${near ? '+1' : '+0'}`,
    `Total ≈ ${v}%`,
  ]
  return { value: v, formula: 'Unpaired: 20 + 2 × high + low, +3 suited, +3 if ace-high, +1 if within two ranks', steps, typicalError: 2 }
}

export function exploreHand(cls: string): Exploration {
  const idx = HAND_RANKING.indexOf(cls)
  if (idx < 0) throw new Error(`unknown hand class ${cls}`)
  const stronger = { pairs: 0, suited: 0, offsuit: 0, total: 0 }
  for (let i = 0; i < idx; i++) {
    const h = HAND_RANKING[i]!
    const n = comboCount(h)
    if (h.length === 2) stronger.pairs += n
    else if (h.endsWith('s')) stronger.suited += n
    else stronger.offsuit += n
    stronger.total += n
  }
  const nb: Neighbour[] = []
  for (let i = Math.max(0, idx - 3); i <= Math.min(HAND_RANKING.length - 1, idx + 3); i++) {
    const h = HAND_RANKING[i]!
    nb.push({ cls: h, equity: HAND_EQUITY[h]! * 100, combos: comboCount(h), endPct: classEndPct(h), current: i === idx })
  }
  return {
    cls,
    combos: comboCount(cls),
    rank: idx + 1,
    stronger,
    strongerPct: (stronger.total / 1326) * 100,
    startPct: classStartPct(cls),
    endPct: classEndPct(cls),
    equity: HAND_EQUITY[cls]! * 100,
    estimate: estimateEquity(cls),
    neighbours: nb,
  }
}

/** Equity of one hand class against the top `pct`% of hands (Monte Carlo, about ±1 point). */
export function equityVsTop(cls: string, pct: number, rng: Rng, iters = 4000): number {
  const hole = classCombos(cls)[0]!
  return equityVsCombos(hole, [], rangeToCombos(topPercentRange(pct)), iters, rng) * 100
}
