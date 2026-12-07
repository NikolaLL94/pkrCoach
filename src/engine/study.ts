// Study tools: your costliest decisions, one-line hand summaries, trends and focus tracking.
import { handClassOf } from './cards'
import type { Analysis } from './coach'
import type { HandRecord } from './record'
import { HERO } from './record'
import { computeStats, leakTitle } from './stats'
import type { Stats } from './stats'

export interface LossItem {
  record: HandRecord
  analysis: Analysis
  loss: number
}

/** The N decisions that cost you the most estimated big blinds. */
export function biggestLosses(records: HandRecord[], n = 10): LossItem[] {
  const out: LossItem[] = []
  for (const r of records) {
    for (const a of r.analyses) {
      if (a.evLossBB !== null && a.evLossBB >= 0.1) out.push({ record: r, analysis: a, loss: a.evLossBB })
    }
  }
  return out.sort((a, b) => b.loss - a.loss).slice(0, n)
}

export function potType(r: HandRecord): string {
  const raises = r.actions.filter((a) => a.street === 'preflop' && a.type === 'raise').length
  return raises === 0 ? 'limped pot' : raises === 1 ? 'single-raised pot' : raises === 2 ? '3-bet pot' : '4-bet+ pot'
}

/** "BTN · AKo · 3-bet pot · river · +12.4bb" */
export function summarizeHand(r: HandRecord): string {
  const pos = r.button === HERO ? 'BTN' : 'BB'
  const cls = handClassOf(r.hole[HERO][0], r.hole[HERO][1])
  const lastStreet = r.actions.length ? r.actions[r.actions.length - 1]!.street : 'preflop'
  const end = r.showdown ? 'showdown' : `ended ${lastStreet}`
  const net = `${r.heroNetBB >= 0 ? '+' : ''}${r.heroNetBB.toFixed(1)}bb`
  return `${pos} · ${cls} · ${potType(r)} · ${end} · ${net}`
}

export interface TrendRow {
  label: string
  now: number | null
  before: number | null
  delta: number | null
  /** true when a higher number is good */
  higherBetter: boolean | null
  better: boolean | null
}

export interface Trend {
  window: number
  enough: boolean
  rows: TrendRow[]
}

export function trendOf(records: HandRecord[], window = 200): Trend {
  const sorted = [...records].sort((a, b) => a.ts - b.ts)
  const w = Math.min(window, Math.floor(sorted.length / 2))
  if (w < 30) return { window: w, enough: false, rows: [] }
  const now: Stats = computeStats(sorted.slice(-w))
  const prev: Stats = computeStats(sorted.slice(-2 * w, -w))
  const row = (label: string, a: number | null, b: number | null, higherBetter: boolean | null): TrendRow => {
    const delta = a !== null && b !== null ? a - b : null
    const better = delta === null || higherBetter === null || Math.abs(delta) < 0.5 ? null : higherBetter ? delta > 0 : delta < 0
    return { label, now: a, before: b, delta, higherBetter, better }
  }
  return {
    window: w,
    enough: true,
    rows: [
      row('Win rate (bb/100)', now.bb100, prev.bb100, true),
      row('EV lost to mistakes (bb/100)', now.evLossPer100, prev.evLossPer100, false),
      row('VPIP %', now.vpip.pct, prev.vpip.pct, null),
      row('PFR %', now.pfr.pct, prev.pfr.pct, null),
      row('3-bet %', now.threeBet.pct, prev.threeBet.pct, null),
      row('Fold to c-bet %', now.foldToCbet.pct, prev.foldToCbet.pct, null),
      row('Went to showdown %', now.wtsd.pct, prev.wtsd.pct, null),
    ],
  }
}

export function tagCounts(records: HandRecord[]): Record<string, number> {
  const c: Record<string, number> = {}
  for (const r of records) for (const a of r.analyses) for (const t of a.tags) c[t] = (c[t] ?? 0) + 1
  return c
}

export interface FocusProgress {
  tag: string
  title: string
  before: number | null // per 100 hands
  after: number | null
  handsBefore: number
  handsAfter: number
  verdict: string
}

/** Rate of one leak per 100 hands before vs after the focus date. */
export function focusProgress(records: HandRecord[], tag: string, since: number): FocusProgress | null {
  if (!tag) return null
  const before = records.filter((r) => r.ts < since).slice(-300)
  const after = records.filter((r) => r.ts >= since)
  const rate = (rs: HandRecord[]) => (rs.length >= 10 ? ((tagCounts(rs)[tag] ?? 0) / rs.length) * 100 : null)
  const b = rate(before)
  const a = rate(after)
  let verdict = 'Play at least 10 hands after choosing a focus to see progress.'
  if (a !== null && b !== null) verdict = a < b * 0.8 ? 'Improving: this leak now happens less often.' : a > b * 1.2 ? 'Getting worse: slow down and use the checklist before this kind of decision.' : 'About the same: keep drilling it.'
  else if (a !== null) verdict = 'No history before the focus to compare with yet.'
  return { tag, title: leakTitle(tag), before: b, after: a, handsBefore: before.length, handsAfter: after.length, verdict }
}

export interface SessionReview {
  hands: number
  netBB: number
  evLossBB: number
  best: HandRecord | null
  worst: LossItem | null
  topTags: { tag: string; title: string; count: number }[]
  verdicts: Record<string, number>
}

export function sessionReview(records: HandRecord[]): SessionReview {
  const net = records.reduce((s, r) => s + r.heroNetBB, 0)
  const losses = biggestLosses(records, 1)
  const tags = Object.entries(tagCounts(records)).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const verdicts: Record<string, number> = {}
  for (const r of records) for (const a of r.analyses) verdicts[a.verdict] = (verdicts[a.verdict] ?? 0) + 1
  return {
    hands: records.length,
    netBB: net,
    evLossBB: records.reduce((s, r) => s + r.evLossBB, 0),
    best: records.length ? records.reduce((a, b) => (b.heroNetBB > a.heroNetBB ? b : a)) : null,
    worst: losses[0] ?? null,
    topTags: tags.map(([tag, count]) => ({ tag, title: leakTitle(tag), count })),
    verdicts,
  }
}
