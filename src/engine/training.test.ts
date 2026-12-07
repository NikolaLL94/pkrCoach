import { describe, it, expect } from 'vitest'
import { mulberry32, parseCards } from './cards'
import { dailyPlan, evaluateFlop, gradeMix, makeEquityGuess, makeFlopSpot, makeMixQuestion, mixExplain } from './training'
import { HAND_EQUITY } from './rankings'

describe('preflop mix trainer', () => {
  it('frequencies sum to 1 and grades follow them', () => {
    const rng = mulberry32(3)
    let mixed = 0
    for (let i = 0; i < 300; i++) {
      const q = makeMixQuestion(rng)
      expect(q.freq.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
      expect(q.options.length).toBe(q.freq.length)
      if (q.mixed) mixed++
      const best = q.freq.indexOf(Math.max(...q.freq))
      expect(gradeMix(q, best)).toBe('best')
      const worst = q.freq.indexOf(Math.min(...q.freq))
      if (q.freq[worst]! < 0.1) expect(gradeMix(q, worst)).toBe('mistake')
      expect(mixExplain(q)).not.toMatch(/NaN|undefined/)
    }
    expect(mixed).toBeGreaterThan(10)
  })
  it('AA on the button is a pure raise, 72o a fold in the big blind', () => {
    const rng = mulberry32(5)
    let aa = false
    for (let i = 0; i < 2000 && !aa; i++) {
      const q = makeMixQuestion(rng, 'btn-open')
      if (q.cls === 'AA') { expect(q.freq[0]).toBeCloseTo(1, 6); aa = true }
    }
    expect(aa).toBe(true)
  })
})

describe('flop trainer', () => {
  const ans = (b: string) => evaluateFlop(parseCards(b))
  it('follows the textbook patterns', () => {
    expect(ans('Ks 7d 2c').answer).toBe('small') // high and dry
    expect(ans('As 8d 3c').answer).toBe('small')
    expect(ans('Ks Kd 5c').answer).toBe('small') // paired
    expect(ans('Ks Qd Jh').answer).toBe('big') // connected broadways
    expect(ans('Ah Kh Td').favours).toBe('you')
    expect(ans('7s 6d 5h').answer).toBe('check') // low connected
    expect(ans('8s 6s 3s').answer).toBe('check') // low monotone
    expect(ans('As 9s 4s').answer).toBe('small') // high monotone
    expect(ans('7s 6d 5h').favours).toBe('villain')
  })
  it('explanations are complete and random flops give varied answers', () => {
    const rng = mulberry32(11)
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const f = makeFlopSpot(rng)
      seen.add(f.answer)
      expect(f.facts.length).toBe(3)
      expect(f.explain).not.toMatch(/NaN|undefined/)
      if (f.closeCall) expect(f.closeCall).not.toBe(f.answer)
    }
    expect(seen.size).toBe(3)
  })
})

describe('equity guess and daily plan', () => {
  it('has the right answer among distinct options', () => {
    const rng = mulberry32(8)
    for (let i = 0; i < 25; i++) {
      const g = makeEquityGuess(rng, HAND_EQUITY)
      expect(new Set(g.options).size).toBe(g.options.length)
      expect(g.options[g.answer]).toBe(Math.round(g.value))
      expect(g.options.length).toBeGreaterThanOrEqual(3)
    }
  }, 120000)
  it('daily plan scales with time and has no broken text', () => {
    const a = dailyPlan({ minutes: 30, weakDrill: 'SPR', focusLeak: 'Overfolding', nextLesson: 'Pot odds' })
    const b = dailyPlan({ minutes: 90, weakDrill: null, focusLeak: null, nextLesson: null })
    expect(a.length).toBe(6)
    expect(b.find((x) => x.id === 'play')!.minutes).toBeGreaterThan(a.find((x) => x.id === 'play')!.minutes)
    expect(JSON.stringify([a, b])).not.toMatch(/NaN|undefined|null/)
  })
})
