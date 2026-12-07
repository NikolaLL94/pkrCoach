// Range estimation: given the action history, estimate the range of hands a player could hold.
// Style-agnostic heuristics (percent bands of the preflop strength ranking; postflop bands of
// current board strength). These are approximations meant for coaching/AI, not solver output.
import type { Rng } from './cards'
import type { ActionRecord, HandState, Seat, Street } from './game'
import { describeAction } from './game'
import { rankCombosByStrength } from './equity'
import type { RankedCombo } from './equity'
import type { Range, WeightedCombo } from './ranges'
import { TOTAL_COMBOS, callShovePct, classCombos, comboCount, pushPct, rangeBand } from './ranges'
import { HAND_RANKING } from './rankings'

type Band = [number, number]

/** One step of a range narrowing "timeline": what the player did and how much of all hands remains. */
export interface RangeStep {
  street: Street
  desc: string
  pct: number // % of all 1,326 starting combos still possible
}

/** Preflop bands in percent (0 = best hand, 100 = worst) for the action just taken. */
export function preflopBands(isButton: boolean, raisesBefore: number, a: ActionRecord, effBB: number): Band[] {
  const shortStack = effBB <= 22
  if (shortStack && a.type === 'raise' && a.isAllIn) {
    if (raisesBefore === 0) return isButton ? [[0, pushPct(effBB)]] : [[0, 25]]
    return [[0, Math.max(6, 18 - (raisesBefore - 1) * 5)]]
  }
  if (shortStack && a.type === 'call' && raisesBefore >= 1 && a.isAllIn) {
    return [[0, callShovePct(effBB)]]
  }
  switch (raisesBefore) {
    case 0:
      if (isButton) return a.type === 'raise' ? [[0, 70]] : [[35, 92]]
      return a.type === 'raise' ? [[0, 24]] : [[12, 100]]
    case 1:
      return a.type === 'raise' ? [[0, 13]] : [[13, 62]]
    case 2:
      return a.type === 'raise' ? [[0, 7]] : [[8, 34]]
    case 3:
      return a.type === 'raise' ? [[0, 3.5]] : [[3, 14]]
    default:
      return a.type === 'raise' ? [[0, 2.5]] : [[0, 6]]
  }
}

export function preflopRangeFor(state: HandState, seat: Seat, trace?: RangeStep[]): Range {
  const effBB = Math.min(state.startStacks[0], state.startStacks[1]) / state.bb
  const isButton = state.button === seat
  let raises = 0
  const weights = new Map<string, number>()
  for (const cls of HAND_RANKING) weights.set(cls, 1)
  for (const a of state.actions) {
    if (a.street !== 'preflop') break
    if (a.seat === seat && a.type !== 'fold') {
      const bands = preflopBands(isButton, raises, a, effBB)
      const frac = new Map<string, number>()
      for (const [lo, hi] of bands) {
        for (const [cls, w] of rangeBand(lo, hi)) frac.set(cls, Math.min(1, (frac.get(cls) ?? 0) + w))
      }
      for (const cls of HAND_RANKING) weights.set(cls, weights.get(cls)! * (frac.get(cls) ?? 0))
      if (trace) {
        let combos = 0
        for (const [cls, w] of weights) combos += w * comboCount(cls)
        trace.push({ street: 'preflop', desc: describeAction(a, state.bb), pct: (combos / TOTAL_COMBOS) * 100 })
      }
    }
    if (a.type === 'raise') raises++
  }
  return weights
}

/** Postflop bands as fractions (0 = strongest) of the current weighted range. */
export function postflopBands(a: ActionRecord): Band[] {
  if (a.type === 'check') return [[0.12, 1]]
  if (a.type === 'call') {
    const betSize = a.toCallBefore / Math.max(1, a.potBefore - a.toCallBefore)
    const mdf = 1 / (1 + Math.max(0.1, betSize))
    const hi = Math.min(1, mdf * 1.05)
    return [[Math.min(0.08, hi * 0.5), hi]]
  }
  if (a.type === 'raise') {
    if (a.toCallBefore > 0) return [[0, 0.16], [0.93, 1]]
    const s = a.amount / Math.max(1, a.potBefore)
    const v = s <= 0.4 ? 0.45 : s <= 0.7 ? 0.36 : s <= 1.1 ? 0.28 : 0.2
    const bluff = Math.min(0.25, (v * s) / (1 + s))
    return [[0, v], [1 - bluff, 1]]
  }
  return [[0, 1]]
}

function applyBands(w: Float64Array, ranked: RankedCombo[], bands: Band[]): void {
  let total = 0
  for (const r of ranked) total += w[r.a * 52 + r.b]!
  if (total <= 1e-9) return
  const next = new Float64Array(w.length)
  let acc = 0
  let sum = 0
  for (const r of ranked) {
    const idx = r.a * 52 + r.b
    const wt = w[idx]!
    const start = acc
    const end = acc + wt
    let overlap = 0
    for (const [lo, hi] of bands) {
      overlap += Math.max(0, Math.min(end, hi * total) - Math.max(start, lo * total))
    }
    next[idx] = overlap
    sum += overlap
    acc = end
  }
  if (sum < 1e-6) return // inconsistent line: keep the previous range rather than an empty one
  w.set(next)
}

const STREET_LEN: Record<Exclude<Street, 'preflop'>, number> = { flop: 3, turn: 4, river: 5 }

export interface RangeEstimate {
  combos: WeightedCombo[]
  /** Hands per combo with an equity-vs-random value on the latest board (best first), for ranking tools. */
  ranked: RankedCombo[] | null
}

/** Estimate `seat`'s range from the actions visible in `state`. Never looks at hole cards. */
export function estimateRange(state: HandState, seat: Seat, rng: Rng, samples = 40, trace?: RangeStep[]): RangeEstimate {
  const pre = preflopRangeFor(state, seat, trace)
  const w = new Float64Array(52 * 52)
  for (const [cls, weight] of pre) {
    if (weight <= 0) continue
    for (const [a, b] of classCombos(cls)) w[Math.min(a, b) * 52 + Math.max(a, b)] = weight
  }
  const blockBoard = (board: readonly number[]) => {
    for (let a = 0; a < 52; a++) {
      for (let b = a + 1; b < 52; b++) {
        if (board.includes(a) || board.includes(b)) w[a * 52 + b] = 0
      }
    }
  }
  let lastRanked: RankedCombo[] | null = null
  for (const street of ['flop', 'turn', 'river'] as const) {
    const len = STREET_LEN[street]
    if (state.board.length < len) break
    const board = state.board.slice(0, len)
    blockBoard(board)
    const acts = state.actions.filter((a) => a.seat === seat && a.street === street)
    const ranked = rankCombosByStrength(board, rng, samples)
    lastRanked = ranked
    for (const a of acts) {
      applyBands(w, ranked, postflopBands(a))
      if (trace) {
        let total = 0
        for (let i = 0; i < w.length; i++) total += w[i]!
        trace.push({ street, desc: describeAction(a, state.bb), pct: (total / TOTAL_COMBOS) * 100 })
      }
    }
  }
  if (state.board.length > 0) blockBoard(state.board)
  const combos: WeightedCombo[] = []
  for (let a = 0; a < 52; a++) {
    for (let b = a + 1; b < 52; b++) {
      const x = w[a * 52 + b]!
      if (x > 1e-9) combos.push({ a, b, w: x })
    }
  }
  return { combos, ranked: lastRanked }
}
