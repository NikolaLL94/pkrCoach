// Tools for learning ranges: group hands into families you can remember, a "staircase" of cutoffs,
// a paint-from-memory score, and a spaced-review schedule. All built on the baseline range charts.
import { RANK_CHARS } from './cards'
import { BASELINE, chartFor } from './rangeCharts'
import { sixChart } from './sixmax'
import type { Chart, ChartCell, SpotId } from './rangeCharts'
import { HAND_RANKING } from './rankings'
import { TOTAL_COMBOS, comboCount } from './ranges'

export type Paint = 'raise' | 'call' | 'limp'
export type Painted = Record<string, Paint | undefined>

export const baselineChart = (spot: SpotId | string, depthBB = 10): Chart => (/^(c|t)-/.test(spot) ? sixChart(spot, depthBB) : chartFor(BASELINE, spot as SpotId, depthBB))
export const allCells = (chart: Chart): ChartCell[] => chart.rows.flat()
const weightOf = (c: ChartCell, p: Paint): number => c[p]
export const foldWeight = (c: ChartCell): number => Math.max(0, 1 - c.raise - c.call - c.limp)
/** A hand is "in the range" when it takes any action at least half the time. */
export const inRange = (c: ChartCell): boolean => c.raise + c.call + c.limp >= 0.5
export const mainAction = (c: ChartCell): Paint | 'fold' => {
  const best = (['raise', 'call', 'limp'] as const).reduce((a, b) => (c[b] > c[a] ? b : a), 'raise' as Paint)
  return c[best] >= foldWeight(c) && c[best] > 0 ? best : 'fold'
}

// ---------------------------------------------------------------- families
export const FAMILIES = ['Pairs', 'Suited aces', 'Suited broadways', 'Suited K/Q/J with a small card', 'Suited connectors and gappers', 'Other suited', 'Offsuit aces', 'Offsuit broadways', 'Other offsuit'] as const
export type Family = (typeof FAMILIES)[number]

const rk = (ch: string): number => RANK_CHARS.indexOf(ch)
export function familyOf(cls: string): Family {
  if (cls.length === 2) return 'Pairs'
  const hi = rk(cls[0]!)
  const lo = rk(cls[1]!)
  const suited = cls[2] === 's'
  const broad = (r: number) => r >= rk('T')
  if (suited) {
    if (hi === 12) return 'Suited aces'
    if (broad(hi) && broad(lo)) return 'Suited broadways'
    if (hi >= rk('J')) return 'Suited K/Q/J with a small card'
    if (hi - lo <= 3) return 'Suited connectors and gappers'
    return 'Other suited'
  }
  if (hi === 12) return 'Offsuit aces'
  if (broad(hi) && broad(lo)) return 'Offsuit broadways'
  return 'Other offsuit'
}

export interface FamilyRule {
  family: Family
  total: number
  played: number
  rule: string
  fold: string[]
  play: string[]
}
const listText = (xs: string[], max = 9): string => (xs.length > max ? `${xs.slice(0, max).join(', ')} and ${xs.length - max} more` : xs.join(', '))

export function familyRules(chart: Chart): FamilyRule[] {
  const cells = allCells(chart)
  return FAMILIES.map((family) => {
    const members = HAND_RANKING.filter((c) => familyOf(c) === family)
    const byCls = new Map(cells.map((c) => [c.cls, c]))
    const play = members.filter((c) => inRange(byCls.get(c)!))
    const fold = members.filter((c) => !inRange(byCls.get(c)!))
    let rule: string
    if (play.length === members.length) rule = `Play all ${members.length}.`
    else if (play.length === 0) rule = 'Fold them all.'
    else if (play.length >= members.length / 2) rule = `Play all except: ${listText([...fold].reverse().slice(0, 12).reverse(), 12)}.`
    else rule = `Only play: ${listText(play, 12)}.`
    return { family, total: members.length, played: play.length, rule, fold, play }
  }).filter((r) => r.total > 0)
}

// ---------------------------------------------------------------- staircase
export interface LadderRow { high: string; suited: string | null; offsuit: string | null }
/** For each high card: the lowest kicker you still play suited and offsuit (counting down from the top, no gaps). */
export function ladder(chart: Chart): LadderRow[] {
  const byCls = new Map(allCells(chart).map((c) => [c.cls, c]))
  const out: LadderRow[] = []
  for (let h = 12; h >= 1; h--) {
    const scan = (sfx: 's' | 'o'): string | null => {
      let low: string | null = null
      for (let k = h - 1; k >= 0; k--) {
        const cls = RANK_CHARS[h]! + RANK_CHARS[k]! + sfx
        if (inRange(byCls.get(cls)!)) low = RANK_CHARS[k]!
        else break
      }
      return low
    }
    out.push({ high: RANK_CHARS[h]!, suited: scan('s'), offsuit: scan('o') })
  }
  return out
}
/** The lowest pair you play, or null. */
export function lowestPair(chart: Chart): string | null {
  const pairs = allCells(chart).filter((c) => c.cls.length === 2 && inRange(c))
  if (!pairs.length) return null
  return pairs.reduce((a, b) => (rk(a.cls[0]!) < rk(b.cls[0]!) ? a : b)).cls
}

// ---------------------------------------------------------------- numbers
export interface Totals { raise: number; call: number; limp: number; fold: number; played: number; combos: number }
export function totals(chart: Chart): Totals {
  const played = chart.pct.raise + chart.pct.call + chart.pct.limp
  return { raise: chart.pct.raise, call: chart.pct.call, limp: chart.pct.limp, fold: Math.max(0, 100 - played), played, combos: Math.round((played / 100) * TOTAL_COMBOS) }
}
/** 100 squares coloured by action: a picture of "what share of hands". */
export function waffle(t: Totals): (Paint | 'fold')[] {
  const sq: (Paint | 'fold')[] = []
  const n = (x: number) => Math.round(x)
  for (const k of ['raise', 'call', 'limp'] as const) for (let i = 0; i < n(t[k]); i++) sq.push(k)
  while (sq.length < 100) sq.push('fold')
  return sq.slice(0, 100)
}

// ---------------------------------------------------------------- painting
export interface PaintScore {
  correct: number
  total: number
  pct: number
  comboPct: number
  falsePlays: { cls: string; painted: Paint }[] // played but should not be (or wrong action)
  missed: { cls: string; expected: Paint }[] // should be played but left blank / wrong
  hints: number
}
const ok = (c: ChartCell, p: Paint | undefined): boolean => (p ? weightOf(c, p) >= 0.34 : foldWeight(c) >= 0.34)

export function scorePaint(chart: Chart, painted: Painted, hints = 0): PaintScore {
  const cells = allCells(chart)
  let correct = 0
  let comboOk = 0
  const falsePlays: PaintScore['falsePlays'] = []
  const missed: PaintScore['missed'] = []
  for (const c of cells) {
    const p = painted[c.cls]
    const good = ok(c, p)
    if (good) {
      correct++
      comboOk += comboCount(c.cls)
    } else if (p) falsePlays.push({ cls: c.cls, painted: p })
    if (!good) {
      const exp = mainAction(c)
      if (exp !== 'fold') missed.push({ cls: c.cls, expected: exp })
    }
  }
  const rank = (x: string) => HAND_RANKING.indexOf(x)
  falsePlays.sort((a, b) => rank(b.cls) - rank(a.cls)) // weakest hands first: the most embarrassing mistakes
  missed.sort((a, b) => rank(a.cls) - rank(b.cls)) // strongest hands missed first
  return { correct, total: cells.length, pct: Math.round((correct / cells.length) * 100), comboPct: Math.round((comboOk / TOTAL_COMBOS) * 100), falsePlays, missed, hints }
}

/** Plain-language feedback grouped by family, e.g. "You played too many offsuit kings". */
export function feedback(score: PaintScore): string[] {
  const out: string[] = []
  const by = (list: { cls: string }[]): [Family, string[]][] => {
    const m = new Map<Family, string[]>()
    for (const x of list) m.set(familyOf(x.cls), [...(m.get(familyOf(x.cls)) ?? []), x.cls])
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }
  for (const [f, xs] of by(score.falsePlays).slice(0, 2)) out.push(`Too loose with ${f.toLowerCase()}: ${listText(xs, 6)} should not be played that way.`)
  for (const [f, xs] of by(score.missed).slice(0, 2)) out.push(`Too tight with ${f.toLowerCase()}: you missed ${listText(xs, 6)}.`)
  if (!out.length) out.push('No errors. Come back later and try it with fewer hints.')
  return out
}

// ---------------------------------------------------------------- spaced review (Leitner boxes)
export interface RangeProgress { box: number; due: string; best: number; last: number; attempts: number }
export const BOX_DAYS = [0, 1, 3, 7, 14, 30]
const addDays = (iso: string, n: number): string => {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export function afterAttempt(prev: RangeProgress | undefined, pct: number, hintsUsed: number, today: string): RangeProgress {
  const box0 = prev?.box ?? 0
  // 90%+ with at most one hint moves up; under 75% moves back; otherwise stay
  const box = pct >= 90 && hintsUsed <= 1 ? Math.min(BOX_DAYS.length - 1, box0 + 1) : pct < 75 ? Math.max(0, box0 - 1) : box0
  return { box, due: addDays(today, BOX_DAYS[box]!), best: Math.max(prev?.best ?? 0, pct), last: pct, attempts: (prev?.attempts ?? 0) + 1 }
}
export const isDue = (p: RangeProgress | undefined, today: string): boolean => !p || p.due <= today
