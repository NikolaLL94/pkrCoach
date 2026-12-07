import { describe, it, expect } from 'vitest'
import { parseCards, mulberry32, handClassOf, parseCard } from './cards'
import { evaluate, categoryOf } from './evaluator'
import { newHand, applyAction, legalActions, potTotal } from './game'
import type { HandState, Seat } from './game'

const ev = (s: string) => evaluate(parseCards(s))

describe('evaluator', () => {
  it('ranks categories correctly', () => {
    expect(categoryOf(ev('AsKsQsJsTs2d3c'))).toBe(8)
    expect(categoryOf(ev('9s9d9h9c2d3c4h'))).toBe(7)
    expect(categoryOf(ev('KsKdKh2c2d3c4h'))).toBe(6)
    expect(categoryOf(ev('As2s9s7sJs3d4c'))).toBe(5)
    expect(categoryOf(ev('5s6d7h8c9d2c3h'))).toBe(4)
    expect(categoryOf(ev('7s7d7h2c9dKcQh'))).toBe(3)
    expect(categoryOf(ev('7s7d2h2c9dKcQh'))).toBe(2)
    expect(categoryOf(ev('7s7d3h2c9dKcQh'))).toBe(1)
    expect(categoryOf(ev('7s8d3h2c9dKcQh'))).toBe(0)
  })

  it('handles the wheel and prefers higher straights', () => {
    expect(categoryOf(ev('As2d3h4c5d9cKh'))).toBe(4)
    expect(ev('6s5d4h3c2dKcKh')).toBeGreaterThan(ev('As2d3h4c5d9cKh'))
    expect(ev('Ts9d8h7c6d2c3h')).toBeGreaterThan(ev('9s8d7h6c5d2c3h'))
  })

  it('compares kickers and two-pair edge cases', () => {
    expect(ev('AsAdKh2c3d4c9h')).toBeGreaterThan(ev('AsAdQh2c3d4c9h'))
    // three pairs: best two pairs plus best remaining kicker (the third pair's rank counts)
    expect(ev('AsAdKhKc3d3c9h')).toBe(ev('AsAdKhKc2d2c9h')) // both A-K with a 9 kicker
    expect(ev('AsAdKhKc3d3c9h')).toBeGreaterThan(ev('AsAdKhKc2d2c8h'))
    // with three pairs A-K-Q, the 7th card is irrelevant: kicker is the Q
    expect(ev('AsAdKhKcQdQc2h')).toBe(ev('AsAdKhKcQdQc3h'))
    // A-K two pair with a Q kicker beats A-K two pair with a J kicker
    expect(ev('AsAdKhKcQd2c3h')).toBeGreaterThan(ev('AsAdKhKcJd2c3h'))
  })

  it('full house: best trips and pair, handles two trips', () => {
    expect(ev('KsKdKhQcQdQc2h')).toBe(ev('KsKdKhQcQd2c3h'))
    expect(categoryOf(ev('KsKdKhQcQdQc2h'))).toBe(6)
  })

  it('flush beats straight and uses the top 5 suited cards', () => {
    expect(ev('AsKsQs9s3s5d6c')).toBeGreaterThan(ev('AsKsQs9s2s5d6c'))
    expect(ev('AsKsQs9s2s5d6c')).toBeGreaterThan(ev('5s6d7h8c9d2c3h'))
    expect(categoryOf(ev('2s3s4s5s7s6d8c'))).toBe(5)
  })

  it('works on 5 and 6 card hands', () => {
    expect(categoryOf(ev('AsKsQsJsTs'))).toBe(8)
    expect(categoryOf(ev('AsAdAhAc2d3c'))).toBe(7)
  })
})

describe('cards', () => {
  it('hand classes', () => {
    expect(handClassOf(parseCard('As'), parseCard('Ks'))).toBe('AKs')
    expect(handClassOf(parseCard('Kd'), parseCard('Ah'))).toBe('AKo')
    expect(handClassOf(parseCard('7d'), parseCard('7h'))).toBe('77')
  })
})

function playRandomHand(seed: number, stacks: [number, number]): HandState {
  const rng = mulberry32(seed)
  let s = newHand({ handNo: seed, button: (seed % 2) as Seat, stacks, sb: 50, bb: 100, rng })
  let guard = 0
  while (!s.finished) {
    if (guard++ > 200) throw new Error('stuck hand')
    const la = legalActions(s)!
    const r = rng()
    if (la.canFold && r < 0.2) s = applyAction(s, { type: 'fold' })
    else if (la.canRaise && r < 0.45) {
      const span = la.maxRaiseTo - la.minRaiseTo
      s = applyAction(s, { type: 'raise', to: la.minRaiseTo + Math.floor(rng() * (span + 1)) })
    } else if (la.canRaise && r < 0.5) s = applyAction(s, { type: 'raise', to: la.maxRaiseTo })
    else if (la.canCall) s = applyAction(s, { type: 'call' })
    else if (la.canCheck) s = applyAction(s, { type: 'check' })
    else s = applyAction(s, { type: 'fold' })
  }
  return s
}

describe('game engine', () => {
  it('posts blinds heads-up with the button as small blind acting first', () => {
    const s = newHand({ handNo: 1, button: 0, stacks: [10000, 10000], sb: 50, bb: 100, rng: mulberry32(1) })
    expect(s.players[0].bet).toBe(50)
    expect(s.players[1].bet).toBe(100)
    expect(s.toAct).toBe(0)
    const la = legalActions(s)!
    expect(la.callAmount).toBe(50)
    expect(la.minRaiseTo).toBe(200)
    expect(la.canCheck).toBe(false)
  })

  it('BB gets the option after a limp, then flop is dealt with BB first', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [10000, 10000], sb: 50, bb: 100, rng: mulberry32(2) })
    s = applyAction(s, { type: 'call' })
    expect(s.toAct).toBe(1)
    expect(legalActions(s)!.canCheck).toBe(true)
    s = applyAction(s, { type: 'check' })
    expect(s.street).toBe('flop')
    expect(s.board.length).toBe(3)
    expect(s.toAct).toBe(1)
  })

  it('min-raise sizing follows the last raise increment', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [20000, 20000], sb: 50, bb: 100, rng: mulberry32(3) })
    s = applyAction(s, { type: 'raise', to: 300 }) // raise of 200 over the BB
    expect(legalActions(s)!.minRaiseTo).toBe(500)
    s = applyAction(s, { type: 'raise', to: 1000 }) // raise increment 700
    expect(legalActions(s)!.minRaiseTo).toBe(1700)
  })

  it('fold ends the hand and the pot goes to the other player', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [10000, 10000], sb: 50, bb: 100, rng: mulberry32(4) })
    s = applyAction(s, { type: 'fold' })
    expect(s.finished).toBe(true)
    expect(s.result!.winners).toEqual([1])
    expect(s.result!.net).toEqual([-50, 50])
  })

  it('all-in and call runs out the board and conserves chips', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [5000, 5000], sb: 50, bb: 100, rng: mulberry32(5) })
    s = applyAction(s, { type: 'raise', to: 5000 })
    s = applyAction(s, { type: 'call' })
    expect(s.finished).toBe(true)
    expect(s.board.length).toBe(5)
    expect(s.runoutFrom).toBe(0)
    expect(s.result!.net[0] + s.result!.net[1]).toBe(0)
  })

  it('raises are capped at the opponent effective stack and uncalled chips are returned', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [10000, 1000], sb: 50, bb: 100, rng: mulberry32(6) })
    const la = legalActions(s)!
    expect(la.maxRaiseTo).toBe(1000)
    s = applyAction(s, { type: 'raise', to: 9999 })
    expect(s.players[0].bet).toBe(1000)
    s = applyAction(s, { type: 'call' })
    expect(s.finished).toBe(true)
    expect(Math.abs(s.result!.net[0])).toBeLessThanOrEqual(1000)
    expect(s.result!.net[0] + s.result!.net[1]).toBe(0)
  })

  it('short call is all-in and the excess is refunded', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [10000, 10000], sb: 50, bb: 100, rng: mulberry32(7) })
    s = applyAction(s, { type: 'raise', to: 300 })
    s = applyAction(s, { type: 'call' })
    expect(s.street).toBe('flop')
    expect(potTotal(s)).toBe(600)
  })

  it('plays thousands of random hands without stuck states and with chip conservation', () => {
    const depths: [number, number][] = [
      [2000, 2000],
      [10000, 10000],
      [25000, 25000],
      [3000, 12000],
      [80, 5000], // shorter than the small blind
    ]
    for (let i = 1; i <= 4000; i++) {
      const stacks = depths[i % depths.length]!
      const s = playRandomHand(i, stacks)
      expect(s.finished).toBe(true)
      expect(s.result!.net[0] + s.result!.net[1]).toBe(0)
      expect(s.players[0].stack + s.players[1].stack).toBe(stacks[0] + stacks[1])
      expect(s.players[0].stack).toBeGreaterThanOrEqual(0)
      expect(s.players[1].stack).toBeGreaterThanOrEqual(0)
    }
  })
})
