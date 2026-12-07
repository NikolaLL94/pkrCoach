// Cash-game money tools (win rate, variance, bankroll, rake) and tournament results.
import type { HandRecord } from './record'
import { HERO } from './record'

export interface WinrateStats {
  hands: number
  bb100: number
  sd100: number // standard deviation of results per 100 hands, in bb
  se: number // standard error of the win rate (bb/100)
  lo: number // 95% confidence interval
  hi: number
}

export function winrateStats(records: HandRecord[]): WinrateStats {
  const n = records.length
  if (n === 0) return { hands: 0, bb100: 0, sd100: 0, se: 0, lo: 0, hi: 0 }
  const xs = records.map((r) => r.heroNetBB)
  const mean = xs.reduce((a, b) => a + b, 0) / n
  const varr = n > 1 ? xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0
  const sd100 = Math.sqrt(varr) * 10 // sqrt(100) hands
  const se = n > 0 ? (Math.sqrt(varr) / Math.sqrt(n)) * 100 : 0
  const bb100 = mean * 100
  return { hands: n, bb100, sd100, se, lo: bb100 - 1.96 * se, hi: bb100 + 1.96 * se }
}

/** Chance of ever losing the whole bankroll (Brownian motion model): exp(−2 × winrate × bankroll ÷ sd²). Rates are per 100 hands, bankroll in bb. */
export function riskOfRuin(bb100: number, sd100: number, bankrollBB: number): number {
  if (bankrollBB <= 0) return 1
  if (bb100 <= 0) return 1
  if (sd100 <= 0) return 0
  return Math.exp((-2 * bb100 * bankrollBB) / (sd100 * sd100))
}

/** Bankroll (in bb) needed for a given risk of ruin. */
export function bankrollNeeded(bb100: number, sd100: number, targetRisk: number): number {
  if (bb100 <= 0) return Infinity
  return (-Math.log(targetRisk) * sd100 * sd100) / (2 * bb100)
}

/** How many hands before the win rate is known to within ±tolerance (bb/100, 95% confidence). */
export function handsToKnowWinrate(sd100: number, toleranceBB100: number): number {
  if (toleranceBB100 <= 0) return Infinity
  return Math.pow((1.96 * sd100) / toleranceBB100, 2) * 100
}

export interface RakeInput {
  flopPct: number // % of hands that see a flop
  avgPotBB: number // average pot (bb) in hands that see a flop
  rakePct: number // e.g. 5
  capBB: number
}

/** Rake taken per 100 hands (bb) and the share you pay (half, heads-up). */
export function rakePer100(r: RakeInput): { total: number; yours: number } {
  const perPot = Math.min((r.avgPotBB * r.rakePct) / 100, r.capBB)
  const total = r.flopPct * perPot // 100 hands × flopPct% × perPot
  return { total, yours: total / 2 }
}

export interface MatchResult {
  endedAt: number
  won: boolean
  hands: number
  startBB: number
}

/** Group consecutive tournament hands into matches (a match ends when someone is out of chips). */
export function matchResults(records: HandRecord[]): MatchResult[] {
  const sorted = records.filter((r) => r.gameMode === 'match').sort((a, b) => a.ts - b.ts)
  const out: MatchResult[] = []
  let hands = 0
  let startBB = 0
  for (const r of sorted) {
    if (hands === 0) startBB = Math.min(r.startStacks[0], r.startStacks[1]) / r.bb
    hands++
    const heroEnd = r.startStacks[HERO] + r.heroNet
    const vilEnd = r.startStacks[1 - HERO] - r.heroNet
    if (heroEnd <= 0 || vilEnd <= 0) {
      out.push({ endedAt: r.ts, won: vilEnd <= 0, hands, startBB })
      hands = 0
    }
  }
  return out
}
