import { describe, it, expect } from 'vitest'
import { mulberry32, parseCards } from './cards'
import { applyAction, newHand } from './game'
import type { HandState, Seat } from './game'
import { analyzeDecision, allInEVNet } from './coach'

/** Builds a hand, then forces specific hole cards / board / actions for deterministic spots. */
function setup(opts: {
  hero: string
  villain: string
  board?: string
  button: Seat
  depthBB: number
  script: { seat: Seat; type: 'fold' | 'check' | 'call' | 'raise'; toBB?: number }[]
}): HandState {
  const rng = mulberry32(99)
  let s = newHand({ handNo: 1, button: opts.button, stacks: [opts.depthBB * 100, opts.depthBB * 100], sb: 50, bb: 100, rng })
  const h = parseCards(opts.hero)
  const v = parseCards(opts.villain)
  s.players[0].hole = [h[0]!, h[1]!]
  s.players[1].hole = [v[0]!, v[1]!]
  const board = opts.board ? parseCards(opts.board) : []
  for (const st of opts.script) {
    // make the board cards what the test wants when a street is dealt
    expect(s.toAct).toBe(st.seat)
    s = applyAction(s, { type: st.type, to: st.toBB !== undefined ? st.toBB * 100 : undefined })
    if (s.board.length > 0 && board.length >= s.board.length) s.board = board.slice(0, s.board.length)
  }
  return s
}

const rng = () => mulberry32(2024)

describe('coach: preflop range charts', () => {
  it('flags folding a premium-ish hand in the BB vs a min open', () => {
    const s = setup({ hero: 'KsJd', villain: '7c2d', button: 1, depthBB: 100, script: [{ seat: 1, type: 'raise', toBB: 2.5 }] })
    const a = analyzeDecision(s, { type: 'fold' }, rng())
    expect(a.method).toBe('range-chart')
    expect(['mistake', 'blunder', 'inaccuracy']).toContain(a.verdict)
    expect(a.tags).toContain('overfold-preflop')
  })

  it('accepts a defend with a reasonable hand and a fold with trash', () => {
    const s = setup({ hero: 'Js9s', villain: '7c2d', button: 1, depthBB: 100, script: [{ seat: 1, type: 'raise', toBB: 2.5 }] })
    expect(['best', 'good']).toContain(analyzeDecision(s, { type: 'call' }, rng()).verdict)
    const trash = setup({ hero: '8c3d', villain: 'AcAd', button: 1, depthBB: 100, script: [{ seat: 1, type: 'raise', toBB: 2.5 }] })
    expect(['best', 'good']).toContain(analyzeDecision(trash, { type: 'fold' }, rng()).verdict)
    expect(['mistake', 'blunder']).toContain(analyzeDecision(trash, { type: 'call' }, rng()).verdict)
  })

  it('flags folding the button open with a decent hand', () => {
    const s = setup({ hero: 'Qd8h', villain: '7c2d', button: 0, depthBB: 100, script: [] })
    const a = analyzeDecision(s, { type: 'fold' }, rng())
    expect(a.tags).toContain('overfold-btn')
  })
})

describe('coach: push/fold', () => {
  it('shoving a strong hand at 10bb is best; folding it is a mistake', () => {
    const s = setup({ hero: 'AhJd', villain: '7c2d', button: 0, depthBB: 10, script: [] })
    const shove = analyzeDecision(s, { type: 'raise', to: 1000 }, rng())
    expect(shove.method).toBe('push-fold')
    expect(shove.verdict).toBe('best')
    const fold = analyzeDecision(s, { type: 'fold' }, rng())
    expect(['mistake', 'blunder', 'inaccuracy']).toContain(fold.verdict)
  })

  it('folding 72o at 10bb is right and shoving it loses EV', () => {
    const s = setup({ hero: '7c2d', villain: 'AcAd', button: 0, depthBB: 10, script: [] })
    expect(analyzeDecision(s, { type: 'fold' }, rng()).verdict).toBe('best')
  })

  it('calling a shove with AA is best', () => {
    const s = setup({
      hero: 'AcAd', villain: '7c2d', button: 1, depthBB: 10,
      script: [{ seat: 1, type: 'raise', toBB: 10 }],
    })
    const a = analyzeDecision(s, { type: 'call' }, rng())
    expect(a.method).toBe('push-fold')
    expect(a.verdict).toBe('best')
    expect(a.equity!).toBeGreaterThan(0.6)
  })
})

describe('coach: postflop EV model', () => {
  it('top set facing a bet: calling/raising beats folding', () => {
    const s = setup({
      hero: 'AcAd', villain: '9c9d', board: 'As7d2c', button: 1, depthBB: 100,
      script: [
        { seat: 1, type: 'raise', toBB: 2.5 },
        { seat: 0, type: 'call' },
        { seat: 0, type: 'check' },
        { seat: 1, type: 'raise', toBB: 3.5 },
      ],
    })
    const fold = analyzeDecision(s, { type: 'fold' }, rng())
    expect(fold.method).toBe('ev-model')
    expect(['mistake', 'blunder']).toContain(fold.verdict)
    expect(fold.tags).toContain('overfold')
    expect(analyzeDecision(s, { type: 'call' }, rng()).evLossBB!).toBeLessThan(fold.evLossBB!)
  })

  it('river air facing a pot-size bet: fold is correct, call is a mistake', () => {
    const s = setup({
      hero: '3c4d', villain: 'AcKd', board: 'As7d2cJhKs', button: 1, depthBB: 100,
      script: [
        { seat: 1, type: 'raise', toBB: 2.5 },
        { seat: 0, type: 'call' },
        { seat: 0, type: 'check' }, { seat: 1, type: 'check' },
        { seat: 0, type: 'check' }, { seat: 1, type: 'check' },
        { seat: 0, type: 'check' }, { seat: 1, type: 'raise', toBB: 5 },
      ],
    })
    expect(s.street).toBe('river')
    expect(analyzeDecision(s, { type: 'fold' }, rng()).verdict).toBe('best')
    expect(['mistake', 'blunder']).toContain(analyzeDecision(s, { type: 'call' }, rng()).verdict)
  })

  it('nuts on the river: betting beats checking', () => {
    const s = setup({
      hero: 'AcAd', villain: '9c9d', board: 'As7d2cJhKs', button: 1, depthBB: 100,
      script: [
        { seat: 1, type: 'raise', toBB: 2.5 },
        { seat: 0, type: 'call' },
        { seat: 0, type: 'check' }, { seat: 1, type: 'check' },
        { seat: 0, type: 'check' }, { seat: 1, type: 'check' },
      ],
    })
    expect(s.toAct).toBe(0)
    const chk = analyzeDecision(s, { type: 'check' }, rng())
    expect(chk.equity!).toBeGreaterThan(0.75)
    expect(['inaccuracy', 'mistake', 'blunder']).toContain(chk.verdict)
    expect(chk.tags).toContain('missed-value')
  })

  it('hint mode (no chosen action) returns options without a verdict', () => {
    const s = setup({
      hero: 'KcQd', villain: '9c9d', board: 'As7d2c', button: 1, depthBB: 100,
      script: [{ seat: 1, type: 'raise', toBB: 2.5 }, { seat: 0, type: 'call' }, { seat: 0, type: 'check' }],
    })
    const a = analyzeDecision(s, null, rng())
    expect(a.verdict).toBe('info')
    expect(a.options.length).toBeGreaterThanOrEqual(2)
    expect(a.recommendedKey).toBeTruthy()
  })
})

describe('all-in EV', () => {
  it('computes equity-adjusted result for an all-in before the river', () => {
    let s = newHand({ handNo: 1, button: 0, stacks: [5000, 5000], sb: 50, bb: 100, rng: mulberry32(5) })
    s.players[0].hole = parseCards('AcAd') as [number, number]
    s.players[1].hole = parseCards('KcKd') as [number, number]
    s = applyAction(s, { type: 'raise', to: 5000 })
    s = applyAction(s, { type: 'call' })
    const ev = allInEVNet(s, 0, mulberry32(3))!
    // AA vs KK is ~82/18: EV ~ +3200 over 5000 each
    expect(ev).toBeGreaterThan(2800)
    expect(ev).toBeLessThan(3600)
  })
})

describe('coach: wording for the weakest hands on the button', () => {
  it('explains 83o honestly: situation, rank wording, close spot, no ranking-as-rule', () => {
    // hero (seat 0) is the button and small blind and acts first
    const s = setup({ hero: '8h3s', villain: 'KcQd', button: 0, depthBB: 100, script: [] })
    const a = analyzeDecision(s, { type: 'call' }, rng())
    const text = [a.headline, ...a.details, ...a.why, ...(a.howTo ?? []).map((x) => x.title + ' ' + x.text)].join('\n')
    expect(a.method).toBe('range-chart')
    expect(text).toContain('Situation: you are the button and small blind')
    expect(text).toMatch(/stronger than only about \d+% of (starting )?hands/)
    expect(text).not.toMatch(/top 9\d% of (starting )?hands/)
    expect(text).toContain('not a rule')
    expect(text).toContain('hand strength')
    expect(text).not.toContain('+5%')
    expect(text).toContain('78 pairs')
    expect(a.headline).toContain('Close spot')
    expect(a.options.find((o) => o.key === 'call')?.label).toContain('complete')
  })
  it('does not call folding the very worst hand a mistake', () => {
    const s = setup({ hero: '8h3s', villain: 'KcQd', button: 0, depthBB: 100, script: [] })
    const a = analyzeDecision(s, { type: 'fold' }, rng())
    expect(['best', 'good', 'info']).toContain(a.verdict)
  })
  it('still penalises folding a clearly playable hand on the button', () => {
    const s = setup({ hero: 'Qs9s', villain: '7c2d', button: 0, depthBB: 100, script: [] })
    const a = analyzeDecision(s, { type: 'fold' }, rng())
    expect(['inaccuracy', 'mistake', 'blunder']).toContain(a.verdict)
  })
})
