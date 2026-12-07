// 6-max micro-stakes spots: cash (100bb) and tournament (any depth). Percentages are simplified,
// solver-inspired baselines, mapped onto the same hand ordering as the rest of the app. They are
// a starting point to beat micro-stakes populations, not exact solver output.
import { chartFromBands } from './rangeCharts'
import type { Band, Chart } from './rangeCharts'
import { callShovePct } from './ranges'

export type Pos = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB'
export type SixSpotId = string
export type Game = 'hu' | 'cash6' | 'mtt6'

export interface SixSpot {
  id: SixSpotId
  game: 'cash6' | 'mtt6'
  group: string
  label: string
  depths?: number[] // tournament spots use a stack slider
  story: string
}

const POS: Pos[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB']
export const RFI: Record<Pos, number> = { UTG: 16, HJ: 20, CO: 27, BTN: 44, SB: 40 }
const POSNAME: Record<Pos, string> = { UTG: 'Under the gun', HJ: 'Hijack', CO: 'Cutoff', BTN: 'Button', SB: 'Small blind' }
// 10bb push range (antes in play) by position, scaled for other depths
const PUSH10: Record<Pos, number> = { UTG: 18, HJ: 22, CO: 28, BTN: 46, SB: 56 }
const CALLSCALE: Record<string, number> = { HJ: 0.6, CO: 0.75, BTN: 1, SB: 1.1 }
const MTT_DEPTHS = [5, 7, 8, 10, 12, 15, 20]
const RFI_DEPTHS = [20, 25, 30, 40, 60, 100]

export const cashDefend: Record<string, { name: string; three: number; call: number }> = {
  UTG: { name: 'an UTG open', three: 5, call: 20 },
  HJ: { name: 'a hijack open', three: 6, call: 23 },
  CO: { name: 'a cutoff open', three: 8, call: 27 },
  BTN: { name: 'a button open', three: 11, call: 32 },
}

export const SIX_SPOTS: SixSpot[] = [
  ...POS.map((p): SixSpot => ({
    id: `c-rfi-${p}`, game: 'cash6', group: 'Cash 6-max: first to act', label: `${POSNAME[p]}: open (${RFI[p]}%)`,
    story: p === 'UTG' ? 'Five players still to act, so only strong hands. Position is the main reason the range grows later.'
      : p === 'SB' ? 'Only the big blind is left, but you are out of position after the flop. Raise or fold, no limping.'
      : p === 'BTN' ? 'Best seat: you act last after the flop. Raise almost half your hands.'
      : 'More players behind you means a tighter range than the button, but wider than early seats.',
  })),
  ...Object.entries(cashDefend).map(([p, d]): SixSpot => ({
    id: `c-bb-vs-${p}`, game: 'cash6', group: 'Cash 6-max: big blind defence', label: `Big blind vs ${d.name}`,
    story: 'You close the action and get a discount. Defend more against late positions, which open wide, and 3-bet value hands for real.',
  })),
  { id: 'c-sb-vs-BTN', game: 'cash6', group: 'Cash 6-max: big blind defence', label: 'Small blind vs a button open', story: 'Out of position against the widest opener. Calling is weak here, so mostly 3-bet or fold.' },
  { id: 'c-co-vs-utg', game: 'cash6', group: 'Cash 6-max: 3-betting', label: 'Cutoff vs an UTG open', story: 'An early open is strong, so continue tighter and mostly with hands that play well in position.' },
  { id: 'c-btn-vs-co', game: 'cash6', group: 'Cash 6-max: 3-betting', label: 'Button vs a cutoff open', story: 'In position against a mid-strength range: 3-bet for value and some bluffs, call plenty.' },
  { id: 'c-open-vs-3bet-oop', game: 'cash6', group: 'Cash 6-max: facing a 3-bet', label: 'Early open faces a 3-bet (UTG/HJ)', story: 'Your range was tight and you often play out of position. Continue with the top of your range.' },
  { id: 'c-open-vs-3bet-ip', game: 'cash6', group: 'Cash 6-max: facing a 3-bet', label: 'Late open faces a 3-bet (CO/BTN)', story: 'You have position and a wide range, so you can call more. At micros, 3-bets are mostly strong, so do not over-defend.' },
  ...POS.map((p): SixSpot => ({
    id: `t-rfi-${p}`, game: 'mtt6', group: 'Tournament: open raise by stack', label: `${POSNAME[p]}: open`, depths: RFI_DEPTHS,
    story: 'Same ideas as cash, but as stacks shrink you lose room to fold to a 3-bet, so the range tightens a little and the antes add to the pot.',
  })),
  ...POS.map((p): SixSpot => ({
    id: `t-push-${p}`, game: 'mtt6', group: 'Tournament: push or fold', label: `${POSNAME[p]}: shove`, depths: MTT_DEPTHS,
    story: 'Under about 15bb the best play is often all-in. The fewer players left to act and the shorter your stack, the wider you shove.',
  })),
  ...Object.keys(CALLSCALE).map((p): SixSpot => ({
    id: `t-bbcall-${p}`, game: 'mtt6', group: 'Tournament: big blind calls a shove', label: `Big blind vs a ${p === 'SB' ? 'small blind' : POSNAME[p as Pos].toLowerCase()} shove`, depths: MTT_DEPTHS,
    story: 'Compare the price with the shover’s range. A wide shover (button, small blind) deserves a wider call. A tight early shove deserves a tight call.',
  })),
]

export const sixSpot = (id: string): SixSpot | undefined => SIX_SPOTS.find((x) => x.id === id)

const clamp = (x: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, x))
const rfiDepthFactor = (d: number) => (d >= 100 ? 1 : d >= 60 ? 1 : d >= 40 ? 0.95 : d >= 30 ? 0.9 : d >= 25 ? 0.85 : 0.8)
export const pushPctFor = (pos: Pos, d: number): number => clamp(PUSH10[pos] * Math.pow(10 / d, 0.75), 0, 100)

const b = (key: 'raise' | 'call', label: string, lo: number, hi: number): Band => ({ key, label, lo, hi: Math.max(lo, hi) })

export function sixChart(id: string, depth = 10): Chart {
  const [kind, a, c] = id.split('-')
  let bands: Band[] = []
  let note = ''
  if (id.startsWith('c-rfi-') || id.startsWith('t-rfi-')) {
    const p = id.split('-')[2] as Pos
    const f = id.startsWith('t-') ? rfiDepthFactor(depth) : 1
    bands = [b('raise', 'Open-raise', 0, RFI[p] * f)]
    note = id.startsWith('t-') ? `At ${depth}bb. A simplified tightening from the cash range.` : 'Raise to about 2.5bb (3bb from the small blind). Everything else folds.'
  } else if (id.startsWith('c-bb-vs-')) {
    const d = cashDefend[id.split('-')[3]!]!
    bands = [b('raise', '3-bet', 0, d.three), b('call', 'Call', d.three, d.three + d.call)]
    note = 'Plus a few 3-bet bluffs just below the calling range (not shown).'
  } else if (id === 'c-sb-vs-BTN') {
    bands = [b('raise', '3-bet', 0, 12), b('call', 'Call', 12, 20)]
    note = 'Tilted towards 3-betting because calling out of position is hard.'
  } else if (id === 'c-co-vs-utg') {
    bands = [b('raise', '3-bet', 0, 3.5), b('call', 'Call', 3.5, 9)]
  } else if (id === 'c-btn-vs-co') {
    bands = [b('raise', '3-bet', 0, 8), b('call', 'Call', 8, 24)]
  } else if (id === 'c-open-vs-3bet-oop') {
    bands = [b('raise', '4-bet', 0, 3), b('call', 'Call', 3, 10)]
    note = 'Weak hands fold. A few suited aces make good 4-bet bluffs.'
  } else if (id === 'c-open-vs-3bet-ip') {
    bands = [b('raise', '4-bet', 0, 4.5), b('call', 'Call', 4.5, 20)]
  } else if (id.startsWith('t-push-')) {
    const p = id.split('-')[2] as Pos
    bands = [b('raise', 'Shove', 0, pushPctFor(p, depth))]
    note = `Approximate at ${depth}bb with antes. Against very tight callers you can shove a bit wider; if a short stack is behind you, tighten.`
  } else if (id.startsWith('t-bbcall-')) {
    const p = id.split('-')[2]!
    bands = [b('call', 'Call the shove', 0, clamp(callShovePct(depth) * (CALLSCALE[p] ?? 1)))]
    note = `Approximate at ${depth}bb. Near a bubble or pay jump, call tighter than this (ICM).`
  }
  void kind; void a; void c
  return chartFromBands(bands, note)
}

/** Baseline 3-bet and calling frequencies (% of all hands) for a seat facing an open from `opener`. */
export function vsOpen(hero: Pos | 'BB', opener: Pos): { three: number; call: number } {
  const base = cashDefend[opener === 'SB' ? 'BTN' : opener]!
  const k: Record<string, [number, number]> = { BB: [1, 1], SB: [1.1, 0.3], BTN: [1, 0.85], CO: [0.6, 0.4], HJ: [0.4, 0.25], UTG: [0.4, 0.25] }
  const [t, c] = k[hero]!
  return { three: base.three * t, call: base.call * c }
}
