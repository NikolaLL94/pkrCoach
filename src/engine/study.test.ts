import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { applyAction, newHand, legalActions } from './game'
import type { Action, HandState, Seat } from './game'
import { chooseAction } from './ai'
import { analyzeDecision } from './coach'
import type { Analysis } from './coach'
import { buildRecord } from './record'
import type { HandRecord } from './record'
import { STYLES } from './styles'
import { biggestLosses, focusProgress, sessionReview, summarizeHand, trendOf } from './study'

function play(seed: number): HandRecord {
  const rng = mulberry32(seed)
  let s = newHand({ handNo: seed, button: (seed % 2) as Seat, stacks: [5000, 5000], sb: 50, bb: 100, rng })
  const an: Analysis[] = []
  let g = 0
  while (!s.finished && g++ < 40) {
    if (s.toAct === 0) {
      const la = legalActions(s as HandState)!
      const act: Action = la.canCall ? { type: 'call' } : la.canCheck ? { type: 'check' } : { type: 'fold' }
      an.push(analyzeDecision(s, act, rng))
      s = applyAction(s, act)
    } else s = applyAction(s, chooseAction(s, 1, STYLES[0]!, rng))
  }
  const r = buildRecord(s, { gameMode: 'cash', styleId: 'reg' }, an, rng)
  r.ts = seed * 1000
  return r
}

describe('study tools', () => {
  const recs = Array.from({ length: 70 }, (_, i) => play(100 + i))
  it('summarises hands and ranks losses', () => {
    expect(summarizeHand(recs[0]!)).toMatch(/^(BTN|BB) · [AKQJT98765432]{2}[so]? · .+ · [+-]\d/)
    const l = biggestLosses(recs, 10)
    expect(l.length).toBeLessThanOrEqual(10)
    for (let i = 1; i < l.length; i++) expect(l[i - 1]!.loss).toBeGreaterThanOrEqual(l[i]!.loss)
  })
  it('compares two windows and tracks a focus leak', () => {
    const t = trendOf(recs, 30)
    expect(t.enough).toBe(true)
    expect(t.rows.length).toBeGreaterThan(3)
    expect(trendOf(recs.slice(0, 10)).enough).toBe(false)
    const f = focusProgress(recs, 'overfold', recs[35]!.ts)
    expect(f).not.toBeNull()
    expect(f!.verdict.length).toBeGreaterThan(5)
    expect(focusProgress(recs, '', 0)).toBeNull()
  })
  it('reviews a session', () => {
    const r = sessionReview(recs.slice(0, 20))
    expect(r.hands).toBe(20)
    expect(Number.isFinite(r.netBB)).toBe(true)
  })
})
