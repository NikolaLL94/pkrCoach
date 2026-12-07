import { describe, expect, it } from 'vitest'
import { mulberry32, parseCards } from './cards'
import { applyTable, legalTable, newTableHand, seatPos, toHandText } from './table'
import type { TState } from './table'

const play = (s: TState, pick: (la: NonNullable<ReturnType<typeof legalTable>>, r: () => number) => { type: 'fold' | 'check' | 'call' | 'raise'; to?: number }, r: () => number) => {
  let guard = 0
  while (!s.finished && guard++ < 200) s = applyTable(s, pick(legalTable(s)!, r))
  expect(guard).toBeLessThan(200)
  return s
}

describe('table engine', () => {
  it('conserves chips over random hands with 2 to 6 players', () => {
    const r = mulberry32(7)
    for (let i = 0; i < 600; i++) {
      const n = 2 + (i % 5)
      const stacks = Array.from({ length: n }, () => 500 + Math.floor(r() * 20) * 100)
      let s = newTableHand({ id: i, button: i % n, stacks, sb: 50, bb: 100, rng: r, names: stacks.map((_, k) => 'P' + k) })
      s = play(s, (la, rr) => {
        const x = rr()
        if (la.canRaise && x < 0.25) return { type: 'raise', to: la.minRaiseTo + Math.floor(rr() * (la.maxRaiseTo - la.minRaiseTo + 1)) }
        if (la.canCheck) return { type: 'check' }
        return x < 0.6 ? { type: 'call' } : { type: 'fold' }
      }, r)
      expect(s.result!.net.reduce((a, b) => a + b, 0)).toBe(0)
      expect(s.players.reduce((t, p) => t + p.stack, 0)).toBe(stacks.reduce((a, b) => a + b, 0))
      expect(s.board.length === 0 || s.board.length === 5 || s.result!.showdown.length === 0).toBe(true)
    }
  })
  it('heads-up: the button posts the small blind and acts first preflop', () => {
    const s = newTableHand({ id: 1, button: 0, stacks: [1000, 1000], sb: 50, bb: 100, rng: mulberry32(1), names: ['A', 'B'] })
    expect(s.sbSeat).toBe(0)
    expect(s.toAct).toBe(0)
    expect(legalTable(s)!.callAmount).toBe(50)
  })
  it('6-max: UTG acts first and positions are labelled', () => {
    const s = newTableHand({ id: 1, button: 5, stacks: Array(6).fill(1000), sb: 50, bb: 100, rng: mulberry32(1), names: ['a', 'b', 'c', 'd', 'e', 'f'] })
    expect(s.sbSeat).toBe(0)
    expect(s.bbSeat).toBe(1)
    expect(s.toAct).toBe(2)
    expect(seatPos(s, 2)).toBe('UTG')
    expect(seatPos(s, 5)).toBe('BTN')
  })
  it('builds side pots: the short stack can only win what it covered', () => {
    let s = newTableHand({ id: 1, button: 2, stacks: [100, 300, 300], sb: 50, bb: 100, rng: mulberry32(3), names: ['A', 'B', 'C'] })
    // A (short, seat 0) has the best hand, B second, C worst
    s.players[0]!.hole = parseCards('Ah Ad') as [number, number]
    s.players[1]!.hole = parseCards('Kh Kd') as [number, number]
    s.players[2]!.hole = parseCards('7c 2d') as [number, number]
    s.deck = parseCards('3s 9d 4c 8h 5c 6d Jc').reverse()
    // seat 0 = SB(50 in), seat 1 = BB(100): toAct is button seat 2
    s = applyTable(s, { type: 'raise', to: 300 }) // C shoves
    s = applyTable(s, { type: 'call' }) // A calls all-in for 100 total
    s = applyTable(s, { type: 'call' }) // B calls
    expect(s.finished).toBe(true)
    const net = s.result!.net
    expect(net[0]).toBe(200) // wins main pot 300, put in 100
    expect(net[1]).toBe(100) // wins side pot 400? B put in 300, wins 400
    expect(net[2]).toBe(-300)
  })
  it('exports a hand text the reviewer can read', () => {
    let s = newTableHand({ id: 5, button: 0, stacks: [1000, 1000], sb: 50, bb: 100, rng: mulberry32(9), names: ['Hero', 'Bot1'] })
    s = applyTable(s, { type: 'raise', to: 250 })
    s = applyTable(s, { type: 'fold' })
    const t = toHandText(s, 0)
    expect(t).toContain('CoinPoker Hand #5')
    expect(t).toContain('Dealt to Hero [')
    expect(t).toContain('Hero: raises 200 to 250')
  })
})

import { reactive } from 'vue'
describe('reactive state', () => {
  it('applies actions to a Vue reactive state', () => {
    const s = reactive(newTableHand({ id: 1, button: 0, stacks: [1000, 1000, 1000], sb: 50, bb: 100, rng: mulberry32(2), names: ['a', 'b', 'c'] })) as TState
    const n = applyTable(s, { type: 'fold' })
    expect(n.actions).toHaveLength(1)
  })
})
