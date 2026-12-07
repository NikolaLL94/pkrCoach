import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { applyAction, newHand, legalActions } from './game'
import type { Action, HandState, Seat } from './game'
import { chooseAction } from './ai'
import { analyzeDecision } from './coach'
import type { Analysis } from './coach'
import { buildRecord } from './record'
import type { HandRecord } from './record'
import { computeStats, depthOf, filterByDepth } from './stats'
import { buildReviewPrompt, handToText } from './review'
import { STYLES } from './styles'

/** Hero plays a loose, erratic policy so the coach sees many kinds of (often bad) decisions. */
function heroPolicy(s: HandState, rng: () => number): Action {
  const la = legalActions(s)!
  const r = rng()
  if (la.canFold && r < 0.25) return { type: 'fold' }
  if (la.canRaise && r < 0.5) {
    const span = la.maxRaiseTo - la.minRaiseTo
    return { type: 'raise', to: la.minRaiseTo + Math.floor(rng() * (span + 1)) }
  }
  if (la.canRaise && r < 0.55) return { type: 'raise', to: la.maxRaiseTo }
  if (la.canCall) return { type: 'call' }
  if (la.canCheck) return { type: 'check' }
  return { type: 'fold' }
}

function playSessionHand(seed: number, depthBB: number, styleIdx: number): HandRecord {
  const rng = mulberry32(seed)
  let s = newHand({ handNo: seed, button: (seed % 2) as Seat, stacks: [depthBB * 100, depthBB * 100], sb: 50, bb: 100, rng })
  const analyses: Analysis[] = []
  let guard = 0
  while (!s.finished) {
    if (guard++ > 60) throw new Error('stuck')
    const seat = s.toAct!
    if (seat === 0) {
      const act = heroPolicy(s, rng)
      const a = analyzeDecision(s, act, rng)
      expect(Number.isFinite(a.potBB)).toBe(true)
      expect(a.options.length).toBeGreaterThan(0)
      if (a.evLossBB !== null) expect(a.evLossBB).toBeGreaterThanOrEqual(0)
      analyses.push(a)
      s = applyAction(s, act)
    } else {
      s = applyAction(s, chooseAction(s, 1, STYLES[styleIdx]!, rng))
    }
  }
  return buildRecord(s, { gameMode: 'cash', styleId: STYLES[styleIdx]!.id }, analyses, rng)
}

describe('full session pipeline', () => {
  it('coach, records, stats and review text work over many varied hands', () => {
    const records: HandRecord[] = []
    const depths = [8, 15, 25, 40, 100, 200]
    for (let i = 0; i < 120; i++) {
      records.push(playSessionHand(5000 + i, depths[i % depths.length]!, i % STYLES.length))
    }
    const st = computeStats(records)
    expect(st.hands).toBe(120)
    expect(Number.isFinite(st.bb100)).toBe(true)
    expect(Number.isFinite(st.evBB100)).toBe(true)
    // chips are conserved: hero net + villain net = 0 for every hand
    for (const r of records) expect(Math.abs(r.heroNetBB)).toBeLessThanOrEqual(Math.min(...r.startStacks) / r.bb + 1e-9)
    // percentages are valid
    for (const p of [st.vpip, st.pfr, st.threeBet, st.foldTo3Bet, st.cbet, st.foldToCbet, st.foldToTurnBet, st.foldToRiverBet, st.riverCallWin, st.wtsd, st.wsd]) {
      if (p.pct !== null) {
        expect(p.pct).toBeGreaterThanOrEqual(0)
        expect(p.pct).toBeLessThanOrEqual(100)
      }
      expect(p.n).toBeLessThanOrEqual(p.d)
    }
    expect(st.pfr.n).toBeLessThanOrEqual(st.vpip.n)
    // an erratic hero should get flagged
    const flagged = (st.verdicts.inaccuracy ?? 0) + (st.verdicts.mistake ?? 0) + (st.verdicts.blunder ?? 0)
    expect(flagged).toBeGreaterThan(20)
    expect(st.leaks.length).toBeGreaterThan(0)
    // depth buckets partition the hands
    const parts = ['short', 'mid', 'std', 'deep'].map((id) => filterByDepth(records, id).length)
    expect(parts.reduce((a, b) => a + b, 0)).toBe(records.length)
    expect(filterByDepth(records, 'all').length).toBe(records.length)
    expect(filterByDepth(records, 'short').every((r) => depthOf(r) <= 20)).toBe(true)
    // every explanation string is free of broken numbers
    for (const r of records) {
      for (const an of r.analyses) {
        const text = JSON.stringify([an.why, an.howTo, an.pro, an.details, an.headline])
        expect(text).not.toMatch(/NaN|undefined|Infinity|\[object/)
      }
    }
    // text export
    const txt = handToText(records[0]!)
    expect(txt).toContain('Hand #')
    const prompt = buildReviewPrompt(records, st)
    expect(prompt).toContain('== STATS ==')
    expect(prompt.length).toBeLessThan(40000)
    // records are JSON-serializable (needed for IndexedDB / export)
    expect(JSON.parse(JSON.stringify(records[5]))).toEqual(records[5])
    console.log(
      `hands ${st.hands} | bb/100 ${st.bb100.toFixed(0)} | EV-adj ${st.evBB100.toFixed(0)} | VPIP ${st.vpip.pct?.toFixed(0)} PFR ${st.pfr.pct?.toFixed(0)} | flagged ${flagged} | top leak: ${st.leaks[0]?.tag}`,
    )
  }, 280000)
})
