import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { applyAction, newHand } from './game'
import { analyzeDecision } from './coach'
import { CHECKLIST, GROUPS, liveValues } from './checklist'

describe('10-point checklist', () => {
  it('has ten numbered items in known groups, each with why and how', () => {
    expect(CHECKLIST.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    for (const c of CHECKLIST) {
      expect(GROUPS).toContain(c.group)
      expect(c.why.length).toBeGreaterThan(40)
      expect(c.how.length).toBeGreaterThan(40)
    }
  })
  it('fills live values from an analysis without broken text', () => {
    const rng = mulberry32(8)
    let s = newHand({ handNo: 1, button: 0, stacks: [10000, 10000], sb: 50, bb: 100, rng })
    s = applyAction(s, { type: 'raise', to: 250 })
    s = applyAction(s, { type: 'call' })
    s = applyAction(s, { type: 'check' })
    const a = analyzeDecision(s, null, rng, { styleId: 'reg' })
    const v = liveValues(a)
    expect(v[1]).toMatch(/position/i)
    expect(v[2]).toMatch(/bb effective/)
    expect(v[10]).toBeTruthy()
    expect(JSON.stringify(v)).not.toMatch(/NaN|undefined|Infinity/)
    expect(Object.values(liveValues(null)).every((x) => x === null)).toBe(true)
  })
})
