import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { equityVsTop, estimateEquity, exploreHand, normalizeClass } from './handExplorer'
import { HAND_EQUITY, HAND_RANKING } from './rankings'

describe('hand explorer', () => {
  it('normalises input', () => {
    expect(normalizeClass('a2o')).toBe('A2o')
    expect(normalizeClass('2a O')).toBe('A2o')
    expect(normalizeClass('qk s')).toBe('KQs')
    expect(normalizeClass('77')).toBe('77')
    expect(normalizeClass('AK')).toBeNull()
    expect(normalizeClass('AAs')).toBeNull()
    expect(normalizeClass('xyz')).toBeNull()
  })
  it('A2o: 31.8% of hands are stronger, equity 54.9%', () => {
    const e = exploreHand('A2o')
    expect(e.combos).toBe(12)
    expect(e.startPct).toBeCloseTo(31.8, 1)
    expect(e.endPct).toBeCloseTo(32.7, 1)
    expect(e.strongerPct).toBeCloseTo(31.8, 1)
    expect(e.stronger.pairs + e.stronger.suited + e.stronger.offsuit).toBe(e.stronger.total)
    expect(e.equity).toBeCloseTo(54.87, 1)
    expect(e.estimate.value).toBe(53)
    expect(e.neighbours.filter((n) => n.current).length).toBe(1)
  })
  it('every class is explorable and the rule of thumb is close', () => {
    let worst = 0
    let sq = 0
    let n = 0
    for (const cls of HAND_RANKING) {
      const e = exploreHand(cls)
      expect(e.rank).toBeGreaterThan(0)
      const err = Math.abs(estimateEquity(cls).value - HAND_EQUITY[cls]! * 100)
      if (cls.length === 2) expect(err).toBeLessThan(2.2)
      else { worst = Math.max(worst, err); sq += err * err; n++ }
    }
    expect(worst).toBeLessThan(5)
    expect(Math.sqrt(sq / n)).toBeLessThan(2)
  })
  it('simulated equity vs a top range is below equity vs random', () => {
    const vsRandom = HAND_EQUITY['A2o']! * 100
    const vsTop = equityVsTop('A2o', 20, mulberry32(1), 3000)
    expect(vsTop).toBeLessThan(vsRandom)
    expect(vsTop).toBeGreaterThan(30)
  })
})
