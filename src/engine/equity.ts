import type { Card, Rng } from './cards'
import { evaluate } from './evaluator'
import type { WeightedCombo } from './ranges'

export interface RankedCombo {
  a: Card
  b: Card
  eq: number // equity vs a random hand on this board (flop/turn: Monte Carlo; river: exact percentile)
}

/** Equity of `hero` vs a weighted set of villain combos, by Monte Carlo over villain combo + runout. */
export function equityVsCombos(
  hero: readonly [Card, Card],
  board: readonly Card[],
  combos: readonly WeightedCombo[],
  iters: number,
  rng: Rng,
): number {
  const dead = new Uint8Array(52)
  dead[hero[0]] = 1
  dead[hero[1]] = 1
  for (const c of board) dead[c] = 1

  const valid: WeightedCombo[] = []
  for (const c of combos) if (c.w > 0 && !dead[c.a] && !dead[c.b]) valid.push(c)
  if (valid.length === 0) return 0.5
  const cum = new Float64Array(valid.length)
  let total = 0
  for (let i = 0; i < valid.length; i++) {
    total += valid[i]!.w
    cum[i] = total
  }

  const live: number[] = []
  for (let c = 0; c < 52; c++) if (!dead[c]) live.push(c)
  const needed = 5 - board.length
  const h = new Array<number>(7)
  const o = new Array<number>(7)
  h[0] = hero[0]
  h[1] = hero[1]
  for (let i = 0; i < board.length; i++) {
    h[2 + i] = board[i]!
    o[2 + i] = board[i]!
  }
  const picked: number[] = []
  let score = 0
  for (let it = 0; it < iters; it++) {
    const x = rng() * total
    let lo = 0
    let hi = valid.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cum[mid]! < x) lo = mid + 1
      else hi = mid
    }
    const vc = valid[lo]!
    o[0] = vc.a
    o[1] = vc.b
    picked.length = 0
    for (let k = 0; k < needed; k++) {
      let c: number
      do {
        c = live[(rng() * live.length) | 0]!
      } while (c === vc.a || c === vc.b || picked.includes(c))
      picked.push(c)
      h[2 + board.length + k] = c
      o[2 + board.length + k] = c
    }
    const hs = evaluate(h)
    const os = evaluate(o)
    score += hs > os ? 1 : hs === os ? 0.5 : 0
  }
  return score / iters
}

function mcVsRandom(a: Card, b: Card, board: readonly Card[], dead: Uint8Array, samples: number, rng: Rng): number {
  const needed = 5 - board.length
  const h = new Array<number>(7)
  const o = new Array<number>(7)
  h[0] = a
  h[1] = b
  for (let i = 0; i < board.length; i++) {
    h[2 + i] = board[i]!
    o[2 + i] = board[i]!
  }
  const used: number[] = []
  let score = 0
  for (let it = 0; it < samples; it++) {
    used.length = 0
    const draw = (): number => {
      let c: number
      do {
        c = (rng() * 52) | 0
      } while (dead[c] || c === a || c === b || used.includes(c))
      used.push(c)
      return c
    }
    o[0] = draw()
    o[1] = draw()
    for (let k = 0; k < needed; k++) {
      const c = draw()
      h[2 + board.length + k] = c
      o[2 + board.length + k] = c
    }
    const hs = evaluate(h)
    const os = evaluate(o)
    score += hs > os ? 1 : hs === os ? 0.5 : 0
  }
  return score / samples
}

/** Ranks every combo not blocked by the board, best first, by strength on this board. */
export function rankCombosByStrength(board: readonly Card[], rng: Rng, samples = 50): RankedCombo[] {
  const dead = new Uint8Array(52)
  for (const c of board) dead[c] = 1
  const out: RankedCombo[] = []

  if (board.length === 5) {
    const scored: { a: Card; b: Card; s: number }[] = []
    for (let a = 0; a < 52; a++) {
      if (dead[a]) continue
      for (let b = a + 1; b < 52; b++) {
        if (dead[b]) continue
        scored.push({ a, b, s: evaluate([a, b, ...board]) })
      }
    }
    scored.sort((x, y) => y.s - x.s)
    const n = scored.length
    let i = 0
    while (i < n) {
      let j = i
      while (j < n && scored[j]!.s === scored[i]!.s) j++
      // combos strictly below: n - j ; ties share half
      const eq = (n - j + (j - i - 1) / 2) / (n - 1)
      for (let k = i; k < j; k++) out.push({ a: scored[k]!.a, b: scored[k]!.b, eq })
      i = j
    }
    return out
  }

  for (let a = 0; a < 52; a++) {
    if (dead[a]) continue
    for (let b = a + 1; b < 52; b++) {
      if (dead[b]) continue
      out.push({ a, b, eq: mcVsRandom(a, b, board, dead, samples, rng) })
    }
  }
  out.sort((x, y) => y.eq - x.eq)
  return out
}

interface Sampler {
  list: WeightedCombo[]
  cum: Float64Array
  total: number
}

function makeSampler(combos: readonly WeightedCombo[]): Sampler | null {
  const list = combos.filter((c) => c.w > 0)
  if (!list.length) return null
  const cum = new Float64Array(list.length)
  let total = 0
  for (let i = 0; i < list.length; i++) {
    total += list[i]!.w
    cum[i] = total
  }
  return { list, cum, total }
}

function pick(s: Sampler, rng: Rng): WeightedCombo {
  const x = rng() * s.total
  let lo = 0
  let hi = s.list.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (s.cum[mid]! < x) lo = mid + 1
    else hi = mid
  }
  return s.list[lo]!
}

/**
 * Equity of range A against range B on a board ("range advantage"). 0.5 means even.
 * Samples a combo from each range (skipping card conflicts) and a random runout.
 */
export function rangeVsRangeEquity(
  board: readonly Card[],
  a: readonly WeightedCombo[],
  b: readonly WeightedCombo[],
  iters: number,
  rng: Rng,
): number {
  const sa = makeSampler(a)
  const sb = makeSampler(b)
  if (!sa || !sb) return 0.5
  const needed = 5 - board.length
  const ha = new Array<number>(7)
  const hb = new Array<number>(7)
  for (let i = 0; i < board.length; i++) {
    ha[2 + i] = board[i]!
    hb[2 + i] = board[i]!
  }
  let score = 0
  let n = 0
  let attempts = 0
  const used = new Uint8Array(52)
  while (n < iters && attempts < iters * 4) {
    attempts++
    const ca = pick(sa, rng)
    const cb = pick(sb, rng)
    if (ca.a === cb.a || ca.a === cb.b || ca.b === cb.a || ca.b === cb.b) continue
    used.fill(0)
    for (const c of board) used[c] = 1
    used[ca.a] = used[ca.b] = used[cb.a] = used[cb.b] = 1
    ha[0] = ca.a
    ha[1] = ca.b
    hb[0] = cb.a
    hb[1] = cb.b
    for (let k = 0; k < needed; k++) {
      let c: number
      do {
        c = (rng() * 52) | 0
      } while (used[c])
      used[c] = 1
      ha[2 + board.length + k] = c
      hb[2 + board.length + k] = c
    }
    const x = evaluate(ha)
    const y = evaluate(hb)
    score += x > y ? 1 : x === y ? 0.5 : 0
    n++
  }
  return n ? score / n : 0.5
}
