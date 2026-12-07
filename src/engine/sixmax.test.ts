import { describe, expect, it } from 'vitest'
import { SIX_SPOTS, pushPctFor } from './sixmax'
import { allCells, baselineChart, mainAction, scorePaint, totals } from './rangeLearn'
import type { Painted } from './rangeLearn'

describe('6-max spots', () => {
  it('open ranges widen towards the button', () => {
    const p = (id: string) => totals(baselineChart(id)).raise
    expect(p('c-rfi-UTG')).toBeLessThan(p('c-rfi-HJ'))
    expect(p('c-rfi-HJ')).toBeLessThan(p('c-rfi-CO'))
    expect(p('c-rfi-CO')).toBeLessThan(p('c-rfi-BTN'))
  })
  it('big blind defends more against later positions', () => {
    const t = (id: string) => { const x = totals(baselineChart(id)); return x.raise + x.call }
    expect(t('c-bb-vs-UTG')).toBeLessThan(t('c-bb-vs-BTN'))
  })
  it('push ranges widen as the stack shrinks and the seat gets later', () => {
    expect(pushPctFor('BTN', 5)).toBeGreaterThan(pushPctFor('BTN', 10))
    expect(pushPctFor('BTN', 10)).toBeGreaterThan(pushPctFor('UTG', 10))
    expect(pushPctFor('SB', 3)).toBeLessThanOrEqual(100)
  })
  it('every spot builds a chart at every depth and a perfect paint scores 100%', () => {
    for (const s of SIX_SPOTS) for (const d of s.depths ?? [10]) {
      const ch = baselineChart(s.id, d)
      expect(allCells(ch)).toHaveLength(169)
      expect(totals(ch).played).toBeGreaterThan(0)
      const p: Painted = {}
      for (const c of allCells(ch)) { const a = mainAction(c); if (a !== 'fold') p[c.cls] = a }
      expect(scorePaint(ch, p).pct).toBe(100)
    }
  })
})
