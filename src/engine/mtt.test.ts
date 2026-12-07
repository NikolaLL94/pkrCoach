import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { bootstrapDownswing, bountyInChips, icmAnalysis, mWithAntes, orbitCost, payoutStructure, pkoRequiredEquity, probLossAfter, stageOf, stageSteps, tourneyInsights, tourneyStats, tourneysToKnowROI } from './mtt'
import type { TourneyEntry } from './mtt'

describe('payouts and stages', () => {
  it('payout structure sums to 100 and decreases', () => {
    const p = payoutStructure(1000, 15)
    expect(p.length).toBe(150)
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6)
    for (let i = 1; i < p.length; i++) expect(p[i]!).toBeLessThanOrEqual(p[i - 1]!)
    expect(payoutStructure(3, 34).length).toBe(1)
  })
  it('classifies stages', () => {
    expect(stageOf(900, 150, 1000).id).toBe('early')
    expect(stageOf(300, 150, 1000).id).toBe('middle')
    expect(stageOf(160, 150, 1000).id).toBe('bubble')
    expect(stageOf(100, 150, 1000).id).toBe('itm')
    expect(stageOf(8, 150, 1000).id).toBe('final-table')
    expect(stageOf(2, 150, 1000).id).toBe('heads-up')
  })
  it('antes lower M and steps have no broken text', () => {
    const base = { players: 9, paid: 3, field: 90, stack: 30000, avgStack: 20000, sb: 500, bb: 1000, ante: 0, bigBlindAnte: false }
    expect(orbitCost(base)).toBe(1500)
    expect(mWithAntes(base)).toBeCloseTo(20, 6)
    expect(mWithAntes({ ...base, ante: 100 })).toBeCloseTo(30000 / 2400, 6)
    expect(mWithAntes({ ...base, bigBlindAnte: true })).toBeCloseTo(30000 / 2500, 6)
    const text = JSON.stringify(stageSteps(base))
    expect(text).not.toMatch(/NaN|undefined|Infinity/)
  })
})

describe('N-player ICM', () => {
  it('equities sum to the prize pool and bubble factors exceed 1', () => {
    const r = icmAnalysis([4000, 3000, 2000, 1000], [50, 30, 20, 0], 1)
    expect(r.equities.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6)
    expect(r.rows.length).toBe(3)
    for (const row of r.rows) {
      expect(row.bubbleFactor).toBeGreaterThan(1)
      expect(row.requiredEquity).toBeGreaterThan(0.5)
      expect(row.requiredEquity).toBeLessThan(1)
    }
  })
  it('heads-up has bubble factor 1 and required equity 50%', () => {
    const r = icmAnalysis([6000, 4000], [70, 30], 0)
    expect(r.rows[0]!.bubbleFactor).toBeCloseTo(1, 6)
    expect(r.rows[0]!.requiredEquity).toBeCloseTo(0.5, 6)
  })
  it('handles nine players fast enough', () => {
    const t = Date.now()
    const r = icmAnalysis([9, 8, 7, 6, 5, 4, 3, 2, 1].map((x) => x * 1000), payoutStructure(90, 10), 0)
    expect(r.equities.length).toBe(9)
    expect(Date.now() - t).toBeLessThan(15000)
  })
  it('rejects too many players', () => {
    expect(() => icmAnalysis(new Array(10).fill(1000), [100], 0)).toThrow()
  })
})

describe('bounties', () => {
  it('bounty lowers the equity you need', () => {
    expect(pkoRequiredEquity(10, 30, 0)).toBeCloseTo(10 / 30, 6)
    expect(pkoRequiredEquity(10, 30, 10)).toBeCloseTo(0.25, 6)
    expect(bountyInChips(25, 100, 10000, 0.5)).toBeCloseTo(5000, 6)
  })
})

describe('results tracker', () => {
  const mk = (i: number, prize: number, finish: number, players = 500): TourneyEntry => ({ id: String(i), ts: i, name: 't', buyIn: 10, fee: 1, players, finish, prize })
  const entries = Array.from({ length: 60 }, (_, i) => (i % 10 === 0 ? mk(i, 40, 30) : i === 31 ? mk(i, 300, 1) : mk(i, 0, 400)))
  it('computes ROI and ITM', () => {
    const s = tourneyStats(entries)
    expect(s.n).toBe(60)
    expect(s.invested).toBeCloseTo(660, 6)
    expect(s.returned).toBe(6 * 40 + 300)
    expect(s.roi!).toBeCloseTo(((540 - 660) / 660) * 100, 6)
    expect(s.itm!).toBeCloseTo((7 / 60) * 100, 6)
    expect(s.wins).toBe(1)
    expect(s.roiLo!).toBeLessThan(s.roi!)
    expect(s.roiHi!).toBeGreaterThan(s.roi!)
    expect(tourneyInsights(s).length).toBeGreaterThan(1)
    expect(tourneyStats([]).roi).toBeNull()
  })
  it('variance maths', () => {
    expect(probLossAfter(0.2, 6, 100)).toBeCloseTo(0.3694, 3) // z = -0.33
    expect(probLossAfter(0.2, 6, 1000)).toBeCloseTo(0.1461, 3) // z = -1.05
    expect(probLossAfter(0, 6, 100)).toBeCloseTo(0.5, 2)
    expect(tourneysToKnowROI(6, 0.1)).toBeCloseTo(13829.4, 0)
  })
  it('bootstrap needs enough data and gives ordered percentiles', () => {
    expect(bootstrapDownswing(entries.slice(0, 5), 100, 100, mulberry32(1))).toBeNull()
    const d = bootstrapDownswing(entries, 200, 300, mulberry32(2))!
    expect(d.p5Profit).toBeLessThanOrEqual(d.medianProfit)
    expect(d.medianProfit).toBeLessThanOrEqual(d.p95Profit)
    expect(d.p95WorstDrawdown).toBeGreaterThanOrEqual(d.medianWorstDrawdown)
  })
})
