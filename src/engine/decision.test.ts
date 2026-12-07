import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { applyAction, newHand } from './game'
import { analyzeDecision } from './coach'
import { buildSteps, ORDER } from './decision'
import type { TournamentCtx } from './tournament'

const T: TournamentCtx = { level: 2, levels: 8, handsPerLevel: 10, handsLeftInLevel: 6, sb: 100, bb: 200, nextSb: 150, nextBb: 300, heroChips: 12000, villainChips: 8000, startBB: 100, prizes: [100, 0], handsPlayed: 14 }

function hand(depth: number, seed: number) {
  const rng = mulberry32(seed)
  return { rng, s: newHand({ handNo: 1, button: 0, stacks: [depth * 100, depth * 100], sb: 50, bb: 100, rng }) }
}

describe('PROFIT decision steps', () => {
  it('preflop (chart), push/fold and postflop analyses all fill the six sections without broken text', () => {
    for (const [depth, seed] of [[100, 3], [12, 4], [60, 9]] as const) {
      const { rng, s } = hand(depth, seed)
      let st = s
      const out = [analyzeDecision(st, null, rng, { styleId: 'reg', tournament: T })]
      st = applyAction(st, { type: 'call' })
      if (st.toAct === 1) st = applyAction(st, { type: 'check' })
      if (!st.finished && st.street === 'flop' && st.toAct === 1) st = applyAction(st, { type: 'check' })
      if (!st.finished && st.toAct === 0) out.push(analyzeDecision(st, null, rng, { styleId: 'lag' }))
      for (const a of out) {
        const steps = buildSteps(a)
        expect(steps.map((x) => x.key)).toEqual(ORDER)
        for (const k of ['P', 'F', 'T'] as const) expect(steps.find((x) => x.key === k)!.items.length).toBeGreaterThan(0)
        expect(JSON.stringify(steps)).not.toMatch(/NaN|undefined|Infinity|\[object/)
      }
    }
  })
  it('explains the range % and equity numbers in plain English', () => {
    const { rng, s } = hand(100, 21)
    let st = applyAction(s, { type: 'raise', to: 250 })
    st = applyAction(st, { type: 'call' })
    // flop: villain acts first (BB)
    const a = analyzeDecision(applyAction(st, { type: 'check' }), null, rng, { styleId: 'reg' })
    if (a.method === 'ev-model') {
      const txt = a.extra!.map((x) => x.title + x.text).join(' ')
      expect(txt).toMatch(/villain's range/)
      expect(txt).toMatch(/of every 100 deals/)
      expect(a.details[0]).toMatch(/of 1,326 combos/)
    }
  })
  it('tournament context adds a tournament format step', () => {
    const { rng, s } = hand(30, 5)
    const a = analyzeDecision(s, null, rng, { tournament: { ...T, heroChips: 3000, villainChips: 3000 } })
    const f = buildSteps(a).find((x) => x.key === 'F')!
    expect(f.items.map((x) => x.text).join(' ')).toMatch(/M-ratio|ICM|level/i)
  })
})
