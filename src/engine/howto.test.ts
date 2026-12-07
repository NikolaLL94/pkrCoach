import { describe, it, expect } from 'vitest'
import { mulberry32, parseCards } from './cards'
import { applyAction, newHand } from './game'
import type { HandState, Seat } from './game'
import { analyzeDecision } from './coach'
import { countOuts } from './howto'
import { BASELINE, adjustmentsVs, cheatSheet } from './rangeCharts'
import { STYLES, getStyle } from './styles'

describe('countOuts', () => {
  it('flush draw has at least 9 outs, open-ended straight draw 8, gutshot 4', () => {
    expect(countOuts(parseCards('AhKh'), parseCards('2h7hJc'))).toBeGreaterThanOrEqual(9)
    expect(countOuts(parseCards('9c8d'), parseCards('7h6sKc'))).toBeGreaterThanOrEqual(8)
    expect(countOuts(parseCards('9c8d'), parseCards('7h5sKc'))).toBeGreaterThanOrEqual(4)
  })
  it('returns null preflop and on the river', () => {
    expect(countOuts(parseCards('AhKh'), [])).toBeNull()
    expect(countOuts(parseCards('AhKh'), parseCards('2h7hJc9d3s'))).toBeNull()
  })
})

function spot(
  hero: string,
  villain: string,
  board: string,
  button: Seat,
  depthBB: number,
  script: { seat: Seat; type: 'check' | 'call' | 'raise' | 'fold'; toBB?: number }[],
): HandState {
  let s = newHand({ handNo: 1, button, stacks: [depthBB * 100, depthBB * 100], sb: 50, bb: 100, rng: mulberry32(99) })
  const h = parseCards(hero)
  const v = parseCards(villain)
  const b = parseCards(board)
  s.players[0].hole = [h[0]!, h[1]!]
  s.players[1].hole = [v[0]!, v[1]!]
  for (const st of script) {
    s = applyAction(s, { type: st.type, to: st.toBB !== undefined ? st.toBB * 100 : undefined })
    if (s.board.length > 0) s.board = b.slice(0, s.board.length)
  }
  return s
}

const joined = (steps: { title: string; text: string }[]) => steps.map((x) => `${x.title}\n${x.text}`).join('\n')

describe('how-to steps', () => {
  it('facing a bet: real pot-odds numbers, outs, EV formula', () => {
    // villain (button) opens 2.5, hero calls (pot 5bb); flop: hero checks, villain bets 3bb into 5bb -> pot 8bb
    const s = spot('AhKh', '9c9d', '2h7hJc', 1, 100, [
      { seat: 1, type: 'raise', toBB: 2.5 },
      { seat: 0, type: 'call' },
      { seat: 0, type: 'check' },
      { seat: 1, type: 'raise', toBB: 3 },
    ])
    const a = analyzeDecision(s, null, mulberry32(5))
    const text = joined(a.howTo)
    expect(a.howTo.length).toBeGreaterThanOrEqual(4)
    expect(text).toContain('3 ÷ 11') // call 3bb, pot after the call 11bb
    expect(text).toContain('27%') // break-even equity
    expect(text).toMatch(/Rule of 4/) // flop draw: outs x 4
    expect(text).toMatch(/EV of calling/)
  })

  it('river: explains equity as the share of the range you beat, no outs step', () => {
    const s = spot('3c4d', 'AcKd', 'As7d2cJhKs', 1, 100, [
      { seat: 1, type: 'raise', toBB: 2.5 }, { seat: 0, type: 'call' },
      { seat: 0, type: 'check' }, { seat: 1, type: 'check' },
      { seat: 0, type: 'check' }, { seat: 1, type: 'check' },
      { seat: 0, type: 'check' }, { seat: 1, type: 'raise', toBB: 5 },
    ])
    const a = analyzeDecision(s, null, mulberry32(7))
    const text = joined(a.howTo)
    expect(text).toMatch(/share of villain's range/)
    expect(text).not.toMatch(/Rule of (4|2)/)
  })

  it('betting spot: shows bluff break-even fold% and EV of checking', () => {
    const s = spot('KcQd', '9c9d', 'As7d2c', 1, 100, [{ seat: 1, type: 'raise', toBB: 2.5 }, { seat: 0, type: 'call' }])
    expect(s.street).toBe('flop')
    expect(s.toAct).toBe(0) // hero is the big blind and acts first on the flop
    const a = analyzeDecision(s, null, mulberry32(11))
    const text = joined(a.howTo)
    expect(text).toMatch(/EV of checking/)
    expect(text).toMatch(/Bluff math|Value or bluff/)
  })

  it('push/fold: spells out fold%, equity when called and the EV formula', () => {
    const s = spot('AhJd', '7c2d', '', 0, 10, [])
    const a = analyzeDecision(s, null, mulberry32(3))
    const text = joined(a.howTo)
    expect(text).toMatch(/folds .*% of the time/)
    expect(text).toMatch(/EV\(shove\)/)
    expect(text).toMatch(/600 ÷ your stack/)
  })

  it('call vs shove: break-even equity from pot odds', () => {
    const s = spot('AcAd', '7c2d', '', 1, 10, [{ seat: 1, type: 'raise', toBB: 10 }])
    const a = analyzeDecision(s, null, mulberry32(3))
    expect(joined(a.howTo)).toMatch(/Break-even equity/)
  })

  it('preflop chart spot: combos count and range comparison', () => {
    const s = spot('KsJd', '7c2d', '', 1, 100, [{ seat: 1, type: 'raise', toBB: 2.5 }])
    const a = analyzeDecision(s, { type: 'fold' }, mulberry32(3))
    const text = joined(a.howTo)
    expect(text).toMatch(/1,326/)
    expect(text).toMatch(/Price check/)
    expect(a.why.length).toBeGreaterThan(2)
  })

  it('every analysis carries non-empty why and howTo text', () => {
    const s = spot('KcQd', '9c9d', 'As7d2c', 1, 100, [{ seat: 1, type: 'raise', toBB: 2.5 }, { seat: 0, type: 'call' }])
    for (const act of [{ type: 'check' as const }, { type: 'raise' as const, to: 400 }]) {
      const a = analyzeDecision(s, act, mulberry32(2))
      expect(a.why.every((w) => w.length > 20)).toBe(true)
      expect(a.howTo.every((w) => w.title.length > 3 && w.text.length > 20)).toBe(true)
    }
  })
})

describe('cheat sheet and adjustments', () => {
  it('headline numbers are memorable and consistent with the baseline', () => {
    const c = cheatSheet()
    expect(c.items.map((i) => i.key)).toEqual(['open', 'defend', '3bet', '4bet'])
    expect(c.items[0]!.value).toBe(70) // 72% rounded to the nearest 5
    expect(c.mnemonic.split(' - ').length).toBe(4)
    expect(c.shortTable.length).toBeGreaterThan(3)
    expect(BASELINE.open).toBe(72)
  })

  it('adjustments exist for every style and differ between a nit and a maniac', () => {
    for (const s of STYLES) expect(adjustmentsVs(s).length).toBeGreaterThan(0)
    expect(adjustmentsVs(getStyle('nit')).join()).not.toBe(adjustmentsVs(getStyle('maniac')).join())
  })
})
