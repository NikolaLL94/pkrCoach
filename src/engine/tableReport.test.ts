import { describe, expect, it } from 'vitest'
import { mulberry32 } from './cards'
import { STYLES } from './styles'
import { applyTable, legalTable, newTableHand } from './table'
import { botAction } from './tableBot'
import { buildTableReport } from './tableReport'
import type { SessionHand } from './tableReport'

function session(n: number, hands: number, heroLimps: boolean): SessionHand[] {
  const r = mulberry32(99)
  const out: SessionHand[] = []
  for (let i = 0; i < hands; i++) {
    let s = newTableHand({ id: 1000 + i, button: i % n, stacks: Array(n).fill(10000), sb: 50, bb: 100, rng: r, names: ['Hero', ...Array.from({ length: n - 1 }, (_, k) => 'Bot' + (k + 1))] })
    let g = 0
    while (!s.finished && g++ < 300) {
      const seat = s.toAct!
      s = applyTable(s, seat === 0 ? (heroLimps ? { type: 'call' } : botAction(s, 0, STYLES[0]!, r)) : botAction(s, seat, STYLES[(seat + 1) % STYLES.length]!, r))
    }
    out.push({ state: s, hero: 0 })
  }
  return out
}

describe('table report', () => {
  it('summarises a 6-max session', () => {
    const rep = buildTableReport(session(6, 60, false))
    expect(rep.hands).toBe(60)
    expect(rep.stats.vpip).toBeGreaterThan(5)
    expect(rep.byPos.length).toBeGreaterThan(3)
    expect(Number.isFinite(rep.bb100)).toBe(true)
  })
  it('flags a player who calls everything', () => {
    const rep = buildTableReport(session(6, 80, true))
    expect(rep.stats.vpip).toBeGreaterThan(60)
    expect(rep.findings.length).toBeGreaterThan(0)
  })
  it('works heads-up', () => {
    const rep = buildTableReport(session(2, 40, false))
    expect(rep.hands).toBe(40)
  })
})

import { analyzeTable } from './tableCoach'
describe('coach data in the report', () => {
  it('summarises verdicts and EV lost from analyses', () => {
    const r = mulberry32(5)
    const hands: SessionHand[] = []
    for (let i = 0; i < 6; i++) {
      let st = newTableHand({ id: i, button: i % 6, stacks: Array(6).fill(10000), sb: 50, bb: 100, rng: r, names: ['Hero', 'a', 'b', 'c', 'd', 'e'] })
      const an: ReturnType<typeof analyzeTable>[] = []
      let g = 0
      while (!st.finished && g++ < 100) {
        const la = legalTable(st)!
        const act = la.canCheck ? { type: 'check' as const } : { type: 'call' as const }
        if (st.toAct === 0) an.push(analyzeTable(st, act, r))
        st = applyTable(st, act)
      }
      hands.push({ state: st, hero: 0, analyses: an })
    }
    const rep = buildTableReport(hands)
    expect(rep.coach).not.toBeNull()
    expect(rep.coach!.decisions).toBeGreaterThan(0)
    expect(rep.coach!.accuracy).toBeGreaterThanOrEqual(0)
    expect(rep.coach!.accuracy).toBeLessThanOrEqual(100)
    expect(buildTableReport(hands.map((h) => ({ state: h.state, hero: 0 }))).coach).toBeNull()
  })
})
