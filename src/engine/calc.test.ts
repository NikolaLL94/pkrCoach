import { describe, it, expect } from 'vitest'
import {
  alpha, betFractionForPotMultiple, bluffShare, evBet, evCall, geometricFraction, hitChance, impliedOddsNeeded,
  mdf, potOddsRatio, requiredEquity, requiredEquityFromFraction, ruleOfFourAndTwo, spr,
} from './calc'

describe('poker math', () => {
  it('required equity matches the well-known table', () => {
    expect(requiredEquityFromFraction(0.5)).toBeCloseTo(0.25, 5)
    expect(requiredEquityFromFraction(1)).toBeCloseTo(1 / 3, 5)
    expect(requiredEquityFromFraction(2)).toBeCloseTo(0.4, 5)
    expect(requiredEquityFromFraction(1 / 3)).toBeCloseTo(0.2, 5)
    // pot 8 (includes a 3 bet), call 3 -> 3/11
    expect(requiredEquity(8, 3)).toBeCloseTo(3 / 11, 6)
    expect(potOddsRatio(8, 3)).toBeCloseTo(2.667, 2)
  })

  it('mdf, alpha and bluff share are consistent', () => {
    expect(mdf(100, 100)).toBeCloseTo(0.5, 6)
    expect(alpha(100, 100)).toBeCloseTo(0.5, 6)
    expect(mdf(100, 50) + alpha(100, 50)).toBeCloseTo(1, 6)
    expect(bluffShare(1)).toBeCloseTo(1 / 3, 6)
    expect(bluffShare(0.5)).toBeCloseTo(0.25, 6)
  })

  it('outs: exact vs rule of 4 and 2', () => {
    expect(hitChance(9, 47, 2)).toBeCloseTo(0.3498, 3) // flush draw on the flop ~35%
    expect(hitChance(9, 46, 1)).toBeCloseTo(0.1957, 3)
    expect(ruleOfFourAndTwo(9, 2)).toBe(35) // 36 - 1 correction
    expect(ruleOfFourAndTwo(15, 2)).toBe(53) // 60 - 7
    expect(ruleOfFourAndTwo(8, 1)).toBe(16)
  })

  it('EV formulas', () => {
    expect(evCall(0.5, 10, 5)).toBeCloseTo(2.5, 6)
    expect(evCall(0.25, 15, 5)).toBeCloseTo(0, 6) // exactly break-even at 25%
    // pure bluff: pot 100, bet 100, villain folds 50% -> break-even
    expect(evBet(0.5, 0, 100, 100)).toBeCloseTo(0, 6)
    expect(evBet(0.6, 0, 100, 100)).toBeGreaterThan(0)
  })

  it('SPR and geometric sizing', () => {
    expect(spr(300, 100)).toBe(3)
    // SPR 3 over three streets -> about 46% pot each street
    expect(geometricFraction(3, 3)).toBeCloseTo(0.4565, 3)
    // sanity: betting that fraction thrice multiplies the pot by 1+2*3 = 7
    const f = geometricFraction(3, 3)
    expect(Math.pow(1 + 2 * f, 3)).toBeCloseTo(7, 5)
    expect(geometricFraction(0, 3)).toBe(0)
    expect(betFractionForPotMultiple(3)).toBe(1)
  })

  it('implied odds', () => {
    // call 10 into 30 with 20% equity needs 10/0.2 - 30 - 10 = 10 more
    expect(impliedOddsNeeded(30, 10, 0.2)).toBeCloseTo(10, 6)
    expect(impliedOddsNeeded(30, 10, 0.5)).toBe(0)
  })
})
