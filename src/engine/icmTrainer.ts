// Three-handed ICM push/fold trainer: you are the small blind, the button has folded,
// and the big blind calls with a range. Graded by prize equity, with chip EV shown for comparison.
import type { Rng } from './cards'
import { icmEquities } from './calc'
import { equityVsCombos } from './equity'
import { callShovePct } from './ranges'
import { rangeBand, rangeToCombos, classAtPct, classCombos } from './ranges'

export interface IcmSpot {
  stacks: [number, number, number] // bb: you (small blind), big blind, button (already folded)
  prizes: number[]
  cls: string
  effBB: number
  callPct: number
  equity: number // against the big blind's calling range
  foldFreq: number
  chipPush: number // chip EV in bb relative to now
  chipFold: number
  icmNow: number
  icmPush: number
  icmFold: number
  best: 'push' | 'fold'
  chipBest: 'push' | 'fold'
  explain: string
}

const f1 = (x: number): string => x.toFixed(1)

export const PRIZE_SETS: { id: string; label: string; prizes: number[] }[] = [
  { id: 'bubble', label: 'Bubble: 2 of 3 paid (50 / 50 / 0)', prizes: [50, 50, 0] },
  { id: 'steep', label: 'Steep: 65 / 35 / 0', prizes: [65, 35, 0] },
  { id: 'flat', label: 'Flat 3-way: 50 / 30 / 20', prizes: [50, 30, 20] },
]

export function evaluateSpot(stacks: [number, number, number], prizes: number[], cls: string, rng: Rng): IcmSpot {
  const [s0, s1, s2] = stacks
  const sb = 0.5
  const bb = 1
  const E = Math.min(s0, s1)
  const callPct = Math.min(100, callShovePct(Math.max(1, E)))
  const foldFreq = 1 - callPct / 100
  const combos = rangeToCombos(rangeBand(0, callPct))
  const hole = classCombos(cls)[0]!
  const valid = combos.filter((c) => c.a !== hole[0] && c.a !== hole[1] && c.b !== hole[0] && c.b !== hole[1])
  const equity = equityVsCombos(hole, [], valid, 1500, rng)
  const te = (a: number, b: number, c: number) => icmEquities([a, b, c], prizes)[0]!
  const icmNow = te(s0, s1, s2)
  const icmFold = te(s0 - sb, s1 + sb, s2)
  const icmBlind = te(s0 + bb, s1 - bb, s2)
  const icmWin = te(s0 + E, s1 - E, s2)
  const icmLose = te(s0 - E, s1 + E, s2)
  const icmPush = foldFreq * icmBlind + (1 - foldFreq) * (equity * icmWin + (1 - equity) * icmLose)
  const chipPush = foldFreq * bb + (1 - foldFreq) * (E * (2 * equity - 1))
  const chipFold = -sb
  const best = icmPush > icmFold ? 'push' : 'fold'
  const chipBest = chipPush > chipFold ? 'push' : 'fold'
  const explain =
    `Chip EV: push ${chipPush >= 0 ? '+' : ''}${f1(chipPush)}bb vs fold −0.5bb, so chips say ${chipBest}. ` +
    `Prize equity: push ${f1(icmPush)}% vs fold ${f1(icmFold)}% (you hold ${f1(icmNow)}% now), so ICM says ${best}. ` +
    (best !== chipBest
      ? 'The two disagree: with three players left a lost chip costs more prize equity than a won chip gains, so you need more than the chip-EV equity to risk your stack.'
      : 'Both agree here: the edge is big enough that the prize structure does not change the answer.') +
    ` Your hand has ${(equity * 100).toFixed(0)}% against the big blind's calling range (top ${callPct.toFixed(0)}%), who folds ${(foldFreq * 100).toFixed(0)}% of the time.`
  return { stacks, prizes, cls, effBB: E, callPct, equity, foldFreq, chipPush, chipFold, icmNow, icmPush, icmFold, best, chipBest, explain }
}

/** A random spot; hands are drawn from the part of the ranking where the answer is not obvious. */
export function makeSpot(rng: Rng, prizes: number[]): IcmSpot {
  const stack = () => Math.round(5 + rng() * 20)
  const stacks: [number, number, number] = [stack(), stack(), stack()]
  const cls = classAtPct(25 + rng() * 55)
  return evaluateSpot(stacks, prizes, cls, rng)
}
