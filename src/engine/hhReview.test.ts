import { describe, expect, it } from 'vitest'
import { analyseHistory, classOf, splitHands } from './hhReview'

const hand = (id: number, cards: string, bbStack: number, lines: string[], sb = 500, bb = 1000, ante = 125) => `CoinPoker Hand #${id}: NLH (${sb}/${bb}/${ante}) 2026/11/28 12:00:0${id % 10} CET
Tournament 'Test' '1' 7-max Seat #3 is the button
Seat 1: A (20,000 in chips)
Seat 2: B (20,000 in chips)
Seat 3: C (20,000 in chips)
Seat 4: D (${bbStack} in chips)
Seat 5: E (20,000 in chips)
Seat 6: Hero (${bbStack} in chips)
D: posts small blind ${sb}
E: posts big blind ${bb}
*** HOLE CARDS ***
Dealt to Hero [${cards}]
${lines.join('\n')}
*** SUMMARY ***
`

describe('hand history review', () => {
  it('reads classes', () => { expect(classOf('Ad 4c')).toBe('A4o'); expect(classOf('7s 6s')).toBe('76s'); expect(classOf('Kh Kd')).toBe('KK') })
  it('splits hands', () => {
    const t = hand(1, 'Ad 4c', 8500, ['Hero: folds']) + '\n\n' + hand(2, 'Kd Kc', 8500, ['Hero: folds'])
    expect(splitHands(t)).toHaveLength(2)
  })
  it('flags a fold with a huge price, an open-limp, and a missed shove', () => {
    // Hero is UTG (first after the big blind at seat 5). 6 players, seat 6 = UTG.
    const t = [
      hand(1, 'Ad 4c', 8500, ['Hero: calls 1000', 'A: folds', 'B: folds', 'C: folds', 'D: folds', 'E: checks']), // open limp from UTG
      hand(2, 'As Ks', 7000, ['Hero: folds', 'A: folds', 'B: folds', 'C: folds', 'D: folds', 'E: checks']), // 7bb unopened fold
      hand(3, 'Kd Kc', 20000, ['Hero: raises 2000 to 3000', 'A: folds', 'B: folds', 'C: folds', 'D: folds', 'E: folds']),
    ].join('\n\n')
    const r = analyseHistory(t)
    expect(r.heroHands).toBe(3)
    expect(r.hero).toBe('Hero')
    const ids = r.findings.map((f) => f.id)
    expect(ids).toContain('openLimp')
    expect(ids).toContain('missedShove')
    expect(r.limps).toBe(1)
    expect(r.pfr).toBe(1)
  })
  it('flags long runs of passivity as possible sit-out', () => {
    const hs: string[] = []
    for (let i = 1; i <= 16; i++) hs.push(hand(i, 'Ac Kc', 20000, ['Hero: folds', 'A: folds', 'B: folds', 'C: folds', 'D: folds', 'E: checks']))
    const r = analyseHistory(hs.join('\n\n'))
    expect(r.findings[0]?.id).toBe('away')
  })
  it('reports no hands for junk input', () => {
    expect(analyseHistory('hello').warnings.length).toBeGreaterThan(0)
  })
})
