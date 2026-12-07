import { describe, expect, it } from 'vitest'
import { mulberry32, parseCards } from './cards'
import { analyzeTable } from './tableCoach'
import { applyTable, legalTable, newTableHand, seatPos } from './table'
import type { TAction, TState } from './table'

const mk = (button: number, stack = 10000, n = 6): TState =>
  newTableHand({ id: 1, button, stacks: Array(n).fill(stack), sb: 50, bb: 100, rng: mulberry32(3), names: Array.from({ length: n }, (_, i) => 'P' + i) })
const give = (s: TState, seat: number, h: string) => { const [a, b] = parseCards(h); s.players[seat]!.hole = [a!, b!] }
const run = (s: TState, ...acts: TAction[]) => acts.reduce((st, a) => applyTable(st, a), s)

describe('table coach: preflop', () => {
  it('UTG: folding 72o is best and opening it is flagged', () => {
    const s = mk(3) // seat 4 = UTG... find the seat to act
    const seat = s.toAct!
    give(s, seat, '7h 2c')
    expect(seatPos(s, seat)).toBe('UTG')
    const a = analyzeTable(s, { type: 'fold' }, mulberry32(1))
    expect(a.verdict).toBe('best')
    const b = analyzeTable(s, { type: 'raise', to: 250 }, mulberry32(1))
    expect(['mistake', 'blunder']).toContain(b.verdict)
    expect(b.tags).toContain('loose-aggression')
    expect(a.why.length).toBeGreaterThan(2)
    expect(a.howTo.length).toBeGreaterThan(1)
    expect(a.pro.length).toBeGreaterThan(0)
  })
  it('UTG: AKs is a raise, folding it is an overfold', () => {
    const s = mk(3)
    give(s, s.toAct!, 'Ah Kh')
    expect(analyzeTable(s, { type: 'raise', to: 250 }, mulberry32(1)).verdict).toBe('best')
    const f = analyzeTable(s, { type: 'fold' }, mulberry32(1))
    expect(['mistake', 'blunder']).toContain(f.verdict)
    expect(f.tags).toContain('overfold-preflop')
  })
  it('button opens wider than UTG: J8s is a raise on the button, fold under the gun', () => {
    const utg = mk(3); give(utg, utg.toAct!, 'Jh 8h')
    expect(analyzeTable(utg, null, mulberry32(1)).recommendedKey).toBe('fold')
    let s = mk(3)
    s = run(s, { type: 'fold' }, { type: 'fold' }) // UTG, HJ fold: CO to act
    s = run(s, { type: 'fold' })
    expect(seatPos(s, s.toAct!)).toBe('BTN')
    give(s, s.toAct!, 'Jh 8h')
    expect(analyzeTable(s, null, mulberry32(1)).recommendedKey).toMatch(/^raise/)
  })
  it('big blind facing a button open defends a wide range but folds trash', () => {
    let s = mk(3)
    s = run(s, { type: 'fold' }, { type: 'fold' }, { type: 'fold' }, { type: 'raise', to: 250 }, { type: 'fold' })
    expect(s.toAct).toBe(s.bbSeat)
    give(s, s.bbSeat, '9h 7h')
    const a = analyzeTable(s, null, mulberry32(1))
    expect(a.recommendedKey).not.toBe('fold')
    expect(a.required).toBeGreaterThan(0)
    give(s, s.bbSeat, '7h 2c')
    expect(analyzeTable(s, null, mulberry32(1)).recommendedKey).toBe('fold')
  })
  it('short stack: shoves a good hand and calls a wide shove with a strong one', () => {
    const s = mk(3, 800)
    give(s, s.toAct!, 'Ah Qd')
    const a = analyzeTable(s, null, mulberry32(1))
    expect(a.method).toBe('push-fold')
    expect(a.recommendedKey).toBe('shove')
    let t = mk(3, 800)
    t = run(t, { type: 'fold' }, { type: 'fold' }, { type: 'fold' }, { type: 'raise', to: 800 }, { type: 'fold' })
    give(t, t.bbSeat, 'Ah Ad')
    const c = analyzeTable(t, null, mulberry32(1))
    expect(c.recommendedKey).toBe('call')
    expect(c.equity).toBeGreaterThan(0.7)
    expect(c.howTo.length).toBeGreaterThan(2)
  })
})

describe('table coach: postflop', () => {
  const toFlop = (): TState => {
    let s = mk(3)
    s = run(s, { type: 'fold' }, { type: 'fold' }, { type: 'fold' }, { type: 'raise', to: 250 }, { type: 'fold' }, { type: 'call' })
    expect(s.street).toBe('flop')
    return s
  }
  it('scores every option with EV and recommends something with a verdict', () => {
    const s = toFlop()
    give(s, s.toAct!, 'Ah Kd')
    s.board = parseCards('As 7c 2d')
    const a = analyzeTable(s, { type: 'check' }, mulberry32(2))
    expect(a.method).toBe('ev-model')
    expect(a.options.length).toBeGreaterThan(2)
    expect(a.equity).toBeGreaterThan(0.6)
    expect(a.verdict).not.toBe('info')
    expect(a.howTo.length).toBeGreaterThan(1)
    expect(a.why.join(' ')).toContain('Step')
  })
  it('flags a fold of a monster against a bet', () => {
    const s = toFlop()
    const first = s.toAct!
    give(s, first, 'Ah Ad')
    s.board = parseCards('Ac 7c 2d')
    const betS = applyTable(s, { type: 'raise', to: legalTable(s)!.minRaiseTo })
    if (betS.toAct !== null) {
      give(betS, betS.toAct, 'Ah Ad')
      const a = analyzeTable(betS, { type: 'fold' }, mulberry32(2))
      expect(['mistake', 'blunder']).toContain(a.verdict)
      expect(a.tags).toContain('overfold')
    }
  })
  it('multiway pots mention the multiway adjustment', () => {
    let s = mk(3)
    s = run(s, { type: 'fold' }, { type: 'fold' }, { type: 'call' }, { type: 'call' }, { type: 'call' }, { type: 'check' })
    expect(s.street).toBe('flop')
    give(s, s.toAct!, 'Kh Qd')
    s.board = parseCards('Ks 7c 2d')
    const a = analyzeTable(s, null, mulberry32(2))
    expect(a.details.join(' ')).toMatch(/Multiway/)
  })
  it('never throws over random play and always returns text and a recommendation', () => {
    const r = mulberry32(11)
    for (let i = 0; i < 80; i++) {
      let s = newTableHand({ id: i, button: i % 6, stacks: Array(6).fill(500 + (i % 5) * 4000), sb: 50, bb: 100, rng: r, names: ['a', 'b', 'c', 'd', 'e', 'f'] })
      let g = 0
      while (!s.finished && g++ < 100) {
        const la = legalTable(s)!
        const a = analyzeTable(s, null, r)
        expect(a.options.some((o) => o.key === a.recommendedKey)).toBe(true)
        expect(a.why.length).toBeGreaterThan(0)
        const x = r()
        s = applyTable(s, la.canRaise && x < 0.2 ? { type: 'raise', to: la.minRaiseTo } : la.canCheck ? { type: 'check' } : x < 0.7 ? { type: 'call' } : { type: 'fold' })
      }
    }
  })
})
