// Range charts for the opponent styles. These mirror the thresholds the opponent AI uses in ai.ts
// (percent of hands by preflop strength), so what you see is what that player actually does.
import { RANK_CHARS } from './cards'
import { TOTAL_COMBOS, callShovePct, classAtPct, classEndPct, classStartPct, comboCount, pushPct, rangeBand } from './ranges'
import { HAND_RANKING } from './rankings'
import type { StyleParams } from './styles'

/** The balanced reference the coach grades you against (same numbers as coach.ts range charts). */
export const BASELINE: StyleParams = {
  id: 'baseline',
  name: 'Recommended baseline (you)',
  blurb: 'The reference ranges the coach grades you against. Use these as your default and deviate to exploit.',
  exploit: 'Start here, then adjust using the notes below for the opponent you are facing.',
  open: 72, limp: 0, defend: 62, threeBet: 13, fourBet: 7, callThreeBet: 34,
  cbet: 0.6, bluff: 0.3, valueThreshold: 0.62, callMargin: 0.02, raiseFreq: 0.15, sizeMult: 1, shoveScale: 1,
}

export type SpotId = 'btn-open' | 'bb-vs-open' | 'btn-vs-3bet' | 'bb-vs-4bet' | 'short-push' | 'short-call'
export type ActionKey = 'raise' | 'call' | 'limp'

/** What each action is called in each spot, for plain-English labels. */
export const ACTION_WORDS: Record<ActionKey, string> = { raise: 'Raise', call: 'Call', limp: 'Limp' }

export interface SpotInfo {
  id: SpotId
  label: string
  short: boolean // uses the stack-depth slider
}

export const SPOTS: SpotInfo[] = [
  { id: 'btn-open', label: 'Button: first action', short: false },
  { id: 'bb-vs-open', label: 'Big blind vs a 2.5bb open', short: false },
  { id: 'btn-vs-3bet', label: 'Button opened, faces a 3-bet', short: false },
  { id: 'bb-vs-4bet', label: 'Big blind 3-bet, faces a 4-bet', short: false },
  { id: 'short-push', label: 'Short stack: button shoves', short: true },
  { id: 'short-call', label: 'Short stack: big blind calls a shove', short: true },
]

export interface ChartCell {
  cls: string
  raise: number
  call: number
  limp: number
  startPct: number // where this hand starts in the strength ranking (0 = strongest)
  endPct: number // cumulative: "this hand and everything stronger = top endPct% of hands"
}

export interface Band {
  key: ActionKey
  label: string
  lo: number
  hi: number
}

export interface Chart {
  rows: ChartCell[][]
  bands: Band[]
  pct: Record<ActionKey, number> // % of all starting hands
  cutoff: Partial<Record<ActionKey, string>> // weakest hand class that still takes the action
  note: string
}

export function bandsFor(style: StyleParams, spot: SpotId, depthBB: number): { bands: Band[]; note: string } {
  switch (spot) {
    case 'btn-open':
      return {
        bands: [
          { key: 'raise', label: 'Open-raise', lo: 0, hi: style.open },
          ...(style.limp > 0 ? [{ key: 'limp' as const, label: 'Limp', lo: style.open, hi: style.open + style.limp }] : []),
        ],
        note: 'Everything else folds.',
      }
    case 'bb-vs-open': {
      const defend = style.defend * Math.pow(2.3 / 2.5, 0.8)
      return {
        bands: [
          { key: 'raise', label: '3-bet', lo: 0, hi: style.threeBet },
          { key: 'call', label: 'Call', lo: style.threeBet, hi: Math.max(style.threeBet, defend) },
        ],
        note: 'Plus an occasional light 3-bet bluff just outside the calling range (not shown).',
      }
    }
    case 'btn-vs-3bet':
      return {
        bands: [
          { key: 'raise', label: '4-bet', lo: 0, hi: style.fourBet },
          { key: 'call', label: 'Call', lo: style.fourBet, hi: Math.max(style.fourBet, style.callThreeBet) },
        ],
        note: 'Everything else folds; some styles also bluff-4-bet a little.',
      }
    case 'bb-vs-4bet': {
      // your 3-bet range is the top threeBet%; against a 4-bet you 5-bet/shove the very top and call with the next slice
      const five = Math.min(style.threeBet, Math.max(2, style.threeBet * 0.25))
      return {
        bands: [
          { key: 'raise', label: '5-bet / shove', lo: 0, hi: five },
          { key: 'call', label: 'Call the 4-bet', lo: five, hi: Math.max(five, style.threeBet * 0.62) },
        ],
        note: 'Only the hands you would 3-bet reach this spot; the rest of your 3-bet range (the weakest bluffs) folds to the 4-bet.',
      }
    }
    case 'short-push':
      return {
        bands: [{ key: 'raise', label: 'Shove', lo: 0, hi: Math.min(100, pushPct(depthBB) * style.shoveScale) }],
        note: `Approximate push range at ${depthBB}bb, scaled by this style.`,
      }
    case 'short-call':
      return {
        bands: [{ key: 'call', label: 'Call the shove', lo: 0, hi: Math.min(100, callShovePct(depthBB) * style.shoveScale) }],
        note: `Approximate calling range at ${depthBB}bb, scaled by this style.`,
      }
  }
}

/** 13x13 grid: pairs on the diagonal, suited above it, offsuit below it. */
export function chartFor(style: StyleParams, spot: SpotId, depthBB = 10): Chart {
  const { bands, note } = bandsFor(style, spot, depthBB)
  return chartFromBands(bands, note)
}

/** Build the grid from explicit percentage bands (used by the 6-max spots too). */
export function chartFromBands(bands: Band[], note: string): Chart {
  const weights = new Map<ActionKey, Map<string, number>>()
  for (const b of bands) weights.set(b.key, rangeBand(b.lo, b.hi))

  const pct: Record<ActionKey, number> = { raise: 0, call: 0, limp: 0 }
  const cutoff: Partial<Record<ActionKey, string>> = {}
  for (const b of bands) {
    const w = weights.get(b.key)!
    for (let i = HAND_RANKING.length - 1; i >= 0; i--) {
      if ((w.get(HAND_RANKING[i]!) ?? 0) > 0) {
        cutoff[b.key] = HAND_RANKING[i]!
        break
      }
    }
  }
  const order = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
  const rows: ChartCell[][] = order.map((ri, i) =>
    order.map((ci, j) => {
      const hi = Math.max(ri, ci)
      const lo = Math.min(ri, ci)
      const cls = i === j ? RANK_CHARS[hi]! + RANK_CHARS[lo]! : RANK_CHARS[hi]! + RANK_CHARS[lo]! + (i < j ? 's' : 'o')
      const cell: ChartCell = {
        cls,
        raise: weights.get('raise')?.get(cls) ?? 0,
        call: weights.get('call')?.get(cls) ?? 0,
        limp: weights.get('limp')?.get(cls) ?? 0,
        startPct: classStartPct(cls),
        endPct: classEndPct(cls),
      }
      for (const k of ['raise', 'call', 'limp'] as const) pct[k] += (cell[k] * comboCount(cls) * 100) / TOTAL_COMBOS
      return cell
    }),
  )
  return { rows, bands, pct, cutoff, note }
}

// ---------------------------------------------------------------- percentile ruler

export interface RulerRow {
  pct: number
  boundary: string // weakest hand class still inside the top `pct`%
  combos: number // how many of the 1,326 combos that is
}

/** "Top 10% goes down to ..." for every 10%, so a range like "70%" has a concrete meaning. */
export function percentileRuler(step = 10): RulerRow[] {
  const rows: RulerRow[] = []
  for (let pct = step; pct <= 100; pct += step) {
    rows.push({ pct, boundary: classAtPct(pct - 0.01), combos: Math.round((pct / 100) * TOTAL_COMBOS) })
  }
  return rows
}

/** Which hand classes are inside the top `pct` percent, split by type. */
export function describeTop(pct: number): { pairs: string; suited: string; offsuit: string; boundary: string; combos: number } {
  const ranks = 'AKQJT98765432'
  const pairs: string[] = []
  const suited: string[] = []
  const offsuit: string[] = []
  for (let i = 0; i < ranks.length; i++) {
    for (let j = i; j < ranks.length; j++) {
      const hi = ranks[i]!
      const lo = ranks[j]!
      if (i === j) {
        const cls = hi + lo
        if (classStartPct(cls) < pct) pairs.push(cls)
      } else {
        const s = hi + lo + 's'
        const o = hi + lo + 'o'
        if (classStartPct(s) < pct) suited.push(s)
        if (classStartPct(o) < pct) offsuit.push(o)
      }
    }
  }
  const compact = (list: string[]) => (list.length ? list.join(' ') : 'none')
  return {
    pairs: compact(pairs),
    suited: compact(suited),
    offsuit: compact(offsuit),
    boundary: classAtPct(pct - 0.01),
    combos: Math.round((pct / 100) * TOTAL_COMBOS),
  }
}

// ---------------------------------------------------------------- memorable cheat sheet

export interface CheatItem {
  key: string
  title: string
  value: number // headline percentage, rounded to something easy to remember
  detail: string
}

export interface CheatSheet {
  mnemonic: string
  items: CheatItem[]
  shortRule: string
  shortTable: { bb: number; push: number; call: number }[]
}

const r5 = (x: number) => Math.round(x / 5) * 5

export function cheatSheet(): CheatSheet {
  const open = chartFor(BASELINE, 'btn-open')
  const bbDef = chartFor(BASELINE, 'bb-vs-open')
  const vs3 = chartFor(BASELINE, 'btn-vs-3bet')
  const openV = r5(open.pct.raise)
  const defV = r5(bbDef.pct.raise + bbDef.pct.call)
  const threeV = Math.round(bbDef.pct.raise)
  const fourV = Math.round(vs3.pct.raise)
  return {
    mnemonic: `${openV} - ${defV} - ${threeV} - ${fourV}`,
    items: [
      {
        key: 'open',
        title: 'Button: raise',
        value: openV,
        detail: `Raise about ${openV}% of hands to 2-3bb (down to ${open.cutoff.raise}). Heads-up the button almost never folds.`,
      },
      {
        key: 'defend',
        title: 'Big blind: defend',
        value: defV,
        detail: `Continue with about ${defV}% vs a 2.5bb open (call down to ${bbDef.cutoff.call}). Fold less against small opens, more against big ones.`,
      },
      {
        key: '3bet',
        title: 'Big blind: 3-bet',
        value: threeV,
        detail: `3-bet about ${threeV}% (down to ${bbDef.cutoff.raise}), to roughly 3x the open.`,
      },
      {
        key: '4bet',
        title: 'Button: 4-bet',
        value: fourV,
        detail: `4-bet about ${fourV}% (down to ${vs3.cutoff.raise}); call up to ${r5(vs3.pct.raise + vs3.pct.call)}% in total vs a 3-bet.`,
      },
    ],
    shortRule: 'Short stacks (about 10-25bb): shove % is roughly 600 divided by your stack in bb.',
    shortTable: [8, 10, 12, 15, 20].map((bb) => ({ bb, push: Math.round(pushPct(bb)), call: Math.round(callShovePct(bb)) })),
  }
}

/** Plain-language adjustments for playing against a given style, derived from its numbers vs the baseline. */
export function adjustmentsVs(style: StyleParams): string[] {
  const out: string[] = []
  const b = BASELINE
  if (style.open >= b.open + 10) out.push(`Opens ${style.open}% (baseline ${b.open}%): its range is full of weak hands - defend and 3-bet wider.`)
  else if (style.open <= b.open - 15) out.push(`Opens only ${style.open}%: its opens are strong, so fold marginal hands in the BB and attack its checks.`)
  if (style.defend <= b.defend - 12) out.push(`Defends only ${style.defend}% of the time: open 100% of hands on the button, it gives up too easily.`)
  else if (style.defend >= b.defend + 12) out.push(`Defends ${style.defend}% (baseline ${b.defend}%): open a bit tighter for value and bluff less after it calls.`)
  if (style.threeBet >= 16) out.push(`3-bets ${style.threeBet}%: 4-bet more and call wider - many of its 3-bets are bluffs.`)
  else if (style.threeBet <= 7) out.push(`3-bets only ${style.threeBet}%: respect its 3-bets and fold the weaker part of your range.`)
  if (style.limp >= 10) out.push(`Limps ${style.limp}% of the time: raise it to isolate and value bet thinly.`)
  if (style.callMargin <= -0.08) out.push('Calls too much after the flop: value bet thin, bluff rarely.')
  if (style.bluff >= 0.45) out.push('Bluffs a lot: call down lighter with medium-strength hands.')
  if (style.bluff <= 0.1) out.push('Rarely bluffs: fold to its big bets unless you have a strong hand.')
  if (!out.length) out.push('No big preflop deviations: play the baseline and win with better decisions.')
  return out
}

// ---------------------------------------------------------------- readable range text

const RANKS_DESC = 'AKQJT98765432'

function runs(idx: number[]): number[][] {
  const out: number[][] = []
  for (const i of [...idx].sort((a, b) => a - b)) {
    const last = out[out.length - 1]
    if (last && last[last.length - 1] === i - 1) last.push(i)
    else out.push([i])
  }
  return out
}

/** Compact notation for the hands that take an action with at least `minWeight` frequency: "66+, A2s+, KTs-K8s, ATo+". */
export function rangeText(chart: Chart, key: ActionKey, minWeight = 0.5): string {
  const has = new Set<string>()
  for (const row of chart.rows) for (const c of row) if (c[key] >= minWeight) has.add(c.cls)
  if (!has.size) return '-'
  const parts: string[] = []
  // pairs: index 0 = AA
  const pairIdx = [...RANKS_DESC].map((r, i) => (has.has(r + r) ? i : -1)).filter((i) => i >= 0)
  for (const run of runs(pairIdx)) {
    const top = RANKS_DESC[run[0]!]!
    const bot = RANKS_DESC[run[run.length - 1]!]!
    if (run.length === 1) parts.push(top + top)
    else if (run[0] === 0) parts.push(`${bot}${bot}+`)
    else parts.push(`${top}${top}-${bot}${bot}`)
  }
  for (const suffix of ['s', 'o'] as const) {
    for (let hi = 0; hi < 12; hi++) {
      const idx = [...RANKS_DESC].map((r, j) => (j > hi && has.has(RANKS_DESC[hi]! + r + suffix) ? j : -1)).filter((j) => j >= 0)
      for (const run of runs(idx)) {
        const h = RANKS_DESC[hi]!
        const a = RANKS_DESC[run[0]!]!
        const b = RANKS_DESC[run[run.length - 1]!]!
        const reachesTop = run[0] === hi + 1
        if (run.length === 1) parts.push(`${h}${a}${suffix}`)
        else if (reachesTop) parts.push(`${h}${b}${suffix}+`)
        else parts.push(`${h}${a}${suffix}-${h}${b}${suffix}`)
      }
    }
  }
  return parts.join(', ')
}
