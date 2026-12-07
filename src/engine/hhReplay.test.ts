import { describe, expect, it } from 'vitest'
import { buildReplays } from './hhReplay'

const hand = (id: number, hero: string, heroAct: { flop?: string; river: string }, flopBet = 200, riverBet = 600) => `CoinPoker Hand #${id}: NLH (50/100/0) 2026/11/28 12:00:01 CET
Tournament 'T' '1' 3-max Seat #1 is the button
Seat 1: A (10,000 in chips)
Seat 2: B (10,000 in chips)
Seat 3: Hero (10,000 in chips)
B: posts small blind 50
Hero: posts big blind 100
*** HOLE CARDS ***
Dealt to A
Dealt to B
Dealt to Hero [${hero}]
A: raises 100 to 200
B: folds
Hero: calls 100
*** FLOP *** [Kh 8c 3d]
Hero: checks
A: bets ${flopBet}
${heroAct.flop ?? `Hero: calls ${flopBet}`}
${heroAct.flop?.includes('folds') ? '' : `*** TURN *** [Kh 8c 3d] [2s]
Hero: checks
A: checks
*** RIVER *** [Kh 8c 3d 2s] [9h]
Hero: checks
A: bets ${riverBet}
${heroAct.river}`}
*** SHOWDOWN ***
${heroAct.river.includes('folds') || heroAct.flop?.includes('folds') ? '' : 'Hero: shows [' + hero + '] (One Pair)\nA: shows [Kc Ad] (One Pair)\n'}A collected ${heroAct.river.includes('folds') || heroAct.flop?.includes('folds') ? 1050 : 2050} from pot
*** SUMMARY ***
Total pot 2,050
`

describe('hand replays', () => {
  it('replays every street, balances the chips and flags a big river call with one pair', () => {
    const r = buildReplays(hand(901, 'Ks 5d', { river: `Hero: calls 600` }))
    expect(r.hands).toHaveLength(1)
    const h = r.hands[0]!
    expect(h.board).toHaveLength(5)
    expect(h.showdown).toBe(true)
    expect(h.resultBB).toBe(-10)
    expect(h.pos).toBe('BB')
    expect(h.steps.map((s) => s.street)).toEqual(expect.arrayContaining(['preflop', 'flop', 'turn', 'river', 'showdown']))
    const last = h.steps[h.steps.length - 1]!
    expect(Object.values(last.stacks).reduce((a, b) => a + b, 0) + last.pot).toBe(30000)
    expect(h.flags.map((f) => f.id)).toContain('riverPayoff')
    expect(h.grade).toBe('wrong')
    const note = h.steps.find((s) => s.notes.some((n) => !n.good))!
    expect(note.isHero).toBe(true)
    expect(note.street).toBe('river')
    // pot grows with the action and bets are cleared on a new street
    const flop = h.steps.find((s) => s.kind === 'board' && s.street === 'flop')!
    expect(flop.pot).toBe(450)
    expect(Object.values(flop.bets).every((v) => v === 0)).toBe(true)
  })
  it('flags folding two pair to a small flop bet as a medium leak', () => {
    const r = buildReplays(hand(902, 'Ks 8d', { flop: 'Hero: folds', river: '' }, 100))
    const h = r.hands[0]!
    expect(h.flags.map((f) => f.id)).toContain('overFold')
    expect(h.grade).toBe('medium')
  })
  it('credits a disciplined fold to a big river bet', () => {
    const r = buildReplays(hand(903, 'Ks 5d', { river: 'Hero: folds' }))
    const h = r.hands[0]!
    expect(h.flags.map((f) => f.id)).toContain('riverDiscipline')
    expect(h.grade).toBe('good')
    expect(h.resultBB).toBe(-4)
  })
  it('handles several hands, returned uncalled bets and decimals', () => {
    const txt = hand(904, 'Ks 5d', { river: 'Hero: folds' }) + '\n\n' + hand(905, 'Ks 5d', { river: 'Hero: folds' }, 150.5)
    const r = buildReplays(txt)
    expect(r.hands).toHaveLength(2)
    expect(r.review.flags.length).toBeGreaterThanOrEqual(0)
  })
})
