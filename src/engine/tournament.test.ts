import { describe, it, expect } from 'vitest'
import { bubbleFactor, handsToBlindOut, icmEquities, icmRequiredEquity, mRatio } from './calc'
import { PRIZE_SPLITS, formatSteps, prizesFor, tournamentEquityHU, zoneOf } from './tournament'
import type { TournamentCtx } from './tournament'

describe('ICM', () => {
  it('equities sum to the prize pool and equal stacks are equal', () => {
    const e = icmEquities([1000, 1000, 1000], [50, 30, 20])
    expect(e.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6)
    expect(e[0]).toBeCloseTo(e[1]!, 8)
    expect(e[1]).toBeCloseTo(33.333, 2)
  })
  it('classic example: big stack equity is below its chip share', () => {
    const e = icmEquities([5000, 3000, 2000], [50, 30, 20])
    expect(e.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6)
    expect(e[0]!).toBeGreaterThan(e[1]!)
    expect(e[0]!).toBeLessThan(50) // 50% of chips is worth less than 50% of the prizes
    expect(e[2]!).toBeGreaterThan(20) // the short stack is worth more than its chip share
  })
  it('heads-up ICM is linear in chips, so there is no risk premium', () => {
    const prizes: [number, number] = [70, 30]
    const te = (h: number, v: number) => icmEquities([h, v], prizes)[0]!
    expect(te(6000, 4000)).toBeCloseTo(tournamentEquityHU(6000, 4000, prizes), 8)
    // required equity to risk 1000 at 50/50 is exactly 50%
    const need = icmRequiredEquity(te(7000, 3000), te(5000, 5000), te(6000, 4000))
    expect(need).toBeCloseTo(0.5, 8)
    expect(bubbleFactor(te(7000, 3000), te(5000, 5000), te(6000, 4000))).toBeCloseTo(1, 8)
  })
  it('three-handed ICM does create a risk premium', () => {
    const prizes = [50, 30, 20]
    const now = icmEquities([5000, 3000, 2000], prizes)[1]!
    const win = icmEquities([5000, 5000, 0], prizes)[1]! // medium stack doubles through the short stack
    const lose = icmEquities([5000, 0, 5000], prizes)[1]! // medium stack busts
    expect(bubbleFactor(win, lose, now)).toBeGreaterThan(1)
  })
})

describe('tournament helpers', () => {
  it('M-ratio and blind clock', () => {
    expect(mRatio(3000, 100, 200)).toBe(10)
    expect(handsToBlindOut(3000, 100, 200)).toBe(20)
  })
  it('zones follow the effective stack', () => {
    expect(zoneOf(100).id).toBe('deep')
    expect(zoneOf(30).id).toBe('medium')
    expect(zoneOf(15).id).toBe('short')
    expect(zoneOf(8).id).toBe('push')
    expect(zoneOf(3).id).toBe('desperate')
  })
  it('prize splits', () => {
    expect(prizesFor('wta')).toEqual([100, 0])
    expect(prizesFor('nope')).toEqual([100, 0])
    expect(PRIZE_SPLITS.length).toBe(3)
    expect(tournamentEquityHU(5000, 5000, [70, 30])).toBe(50)
  })
})

const t: TournamentCtx = {
  level: 3, levels: 10, handsPerLevel: 10, handsLeftInLevel: 4, sb: 100, bb: 200, nextSb: 150, nextBb: 300,
  heroChips: 6000, villainChips: 4000, startBB: 50, prizes: [70, 30], handsPlayed: 26,
}

describe('format steps', () => {
  it('cash format explains chip EV', () => {
    const s = formatSteps(null, { bb: 100, effBB: 100, isButton: true, invHero: 50, invVillain: 100, toCall: 0 })
    expect(s.length).toBe(1)
    expect(s[0]!.sec).toBe('F')
    expect(s[0]!.text).toMatch(/chip EV/)
  })
  it('tournament format shows level, M, zone, and the ICM equals chip-EV proof when facing a bet', () => {
    const s = formatSteps(t, { bb: 200, effBB: 20, isButton: false, invHero: 400, invVillain: 1200, toCall: 800 })
    const text = s.map((x) => x.title + '\n' + x.text).join('\n')
    expect(s.every((x) => x.sec === 'F')).toBe(true)
    expect(text).toContain('Level 3 of 10')
    expect(text).toContain('150/300') // next level
    expect(text).toMatch(/M-ratio/)
    expect(text).toMatch(/Stack zone/)
    expect(text).not.toMatch(/NaN|undefined|Infinity/)
    // pot after call = 400 + 1200 + 800 = 2400; price = 800/2400 = 33%, and the ICM figure must match
    const m = text.match(/Required equity = .* = (\d+)%, the same as the ordinary pot-odds price of (\d+)%/)
    expect(m).not.toBeNull()
    expect(m![1]).toBe(m![2])
    expect(m![1]).toBe('33')
  })
})
