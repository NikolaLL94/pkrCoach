import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { applyAction, legalActions, newHand } from './game'
import type { Action, Seat } from './game'
import { chooseAction } from './ai'
import { buildRecord } from './record'
import type { HandRecord } from './record'
import { STYLES } from './styles'
import { classify, sizingReading, sizingTells, villainStats } from './profile'

function play(seed: number, styleIdx: number): HandRecord {
  const rng = mulberry32(seed)
  let s = newHand({ handNo: seed, button: (seed % 2) as Seat, stacks: [10000, 10000], sb: 50, bb: 100, rng })
  let g = 0
  while (!s.finished && g++ < 50) {
    if (s.toAct === 0) {
      const la = legalActions(s)!
      const a: Action = la.canCall ? { type: 'call' } : la.canCheck ? { type: 'check' } : { type: 'fold' }
      s = applyAction(s, a)
    } else s = applyAction(s, chooseAction(s, 1, STYLES[styleIdx]!, rng))
  }
  return buildRecord(s, { gameMode: 'cash', styleId: STYLES[styleIdx]!.id }, [], rng)
}

describe('opponent profile', () => {
  it('measures sensible frequencies and classifies styles', () => {
    const byStyle = new Map<string, ReturnType<typeof villainStats>>()
    for (let i = 0; i < STYLES.length; i++) {
      const recs = Array.from({ length: 70 }, (_, k) => play(1000 + i * 1000 + k, i))
      const st = villainStats(recs)
      byStyle.set(STYLES[i]!.id, st)
      for (const f of [st.vpip, st.pfr, st.threeBet, st.foldToOpen, st.cbet, st.foldToCbet, st.wtsd]) {
        expect(f.n).toBeLessThanOrEqual(f.d)
        if (f.pct !== null) { expect(f.pct).toBeGreaterThanOrEqual(0); expect(f.pct).toBeLessThanOrEqual(100) }
      }
      expect(st.pfr.n).toBeLessThanOrEqual(st.vpip.n)
      const p = classify(st)
      expect(p.exploits.length).toBeGreaterThan(0)
      expect(JSON.stringify(p)).not.toMatch(/NaN|undefined/)
    }
    // a nit plays far fewer hands than a maniac
    expect(byStyle.get('nit')!.vpip.pct!).toBeLessThan(byStyle.get('maniac')!.vpip.pct!)
    expect(classify(villainStats([])).type).toBe('unknown')
  }, 240000)
  it('sizing buckets add up and the reading text is clean', () => {
    const recs = Array.from({ length: 90 }, (_, k) => play(9000 + k, k % STYLES.length))
    const b = sizingTells(recs)
    for (const x of b) expect(x.strong + x.pair + x.air).toBe(x.bets)
    expect(JSON.stringify(sizingReading(b))).not.toMatch(/NaN|undefined/)
  }, 240000)
})
