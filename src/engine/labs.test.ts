import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { bankrollNeeded, handsToKnowWinrate, matchResults, rakePer100, riskOfRuin, winrateStats } from './bankroll'
import { evaluateSpot, makeSpot } from './icmTrainer'
import { formatPlan } from './tournament'
import type { TournamentCtx } from './tournament'
import type { HandRecord } from './record'

describe('bankroll maths', () => {
  it('matches the worked examples', () => {
    expect(riskOfRuin(5, 100, 3000)).toBeCloseTo(Math.exp(-3), 6)
    expect(riskOfRuin(-1, 100, 3000)).toBe(1)
    expect(bankrollNeeded(5, 100, Math.exp(-3))).toBeCloseTo(3000, 3)
    expect(handsToKnowWinrate(100, 5)).toBeCloseTo(1536.64 * 100, 0)
    const r = rakePer100({ flopPct: 60, avgPotBB: 8, rakePct: 5, capBB: 3 })
    expect(r.total).toBeCloseTo(24, 6)
    expect(r.yours).toBeCloseTo(12, 6)
    expect(winrateStats([]).hands).toBe(0)
  })
  it('groups tournament hands into matches', () => {
    const mk = (ts: number, net: number): HandRecord => ({ gameMode: 'match', ts, startStacks: [1000, 1000], bb: 100, heroNet: net } as unknown as HandRecord)
    const res = matchResults([mk(1, 200), mk(2, 800), mk(3, -1000), mk(4, 50)])
    expect(res.length).toBe(1)
    expect(res[0]!.won).toBe(false)
    expect(res[0]!.hands).toBe(3)
  })
})

describe('ICM trainer', () => {
  it('produces consistent spots', () => {
    const rng = mulberry32(3)
    for (let i = 0; i < 12; i++) {
      const s = makeSpot(rng, [50, 50, 0])
      expect(['push', 'fold']).toContain(s.best)
      expect(s.equity).toBeGreaterThan(0)
      expect(s.equity).toBeLessThan(1)
      expect(JSON.stringify(s)).not.toMatch(/NaN|undefined|Infinity/)
    }
  })
  it('a premium hand pushes, trash folds on the bubble', () => {
    const rng = mulberry32(5)
    expect(evaluateSpot([10, 10, 10], [50, 50, 0], 'AA', rng).best).toBe('push')
    expect(evaluateSpot([10, 10, 10], [50, 50, 0], '72o', rng).best).toBe('fold')
  })
})

describe('format plan', () => {
  const t: TournamentCtx = { level: 2, levels: 8, handsPerLevel: 10, handsLeftInLevel: 1, sb: 100, bb: 200, nextSb: 150, nextBb: 300, heroChips: 3000, villainChips: 3000, startBB: 30, prizes: [100, 0], handsPlayed: 9 }
  it('is empty for cash and zone-aware for tournaments', () => {
    expect(formatPlan(null, 50, 'call', true)).toEqual([])
    const steps = formatPlan(t, 15, 'raise', true)
    expect(steps[0]!.title).toMatch(/Short/)
    expect(steps.some((s) => /Blinds are about to rise/.test(s.title))).toBe(true)
  })
})
