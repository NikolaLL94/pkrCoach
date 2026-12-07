import { describe, expect, it } from 'vitest'
import { afterAttempt, allCells, baselineChart, familyRules, isDue, ladder, mainAction, scorePaint, totals, waffle } from './rangeLearn'
import type { Painted } from './rangeLearn'
import { SPOTS } from './rangeCharts'

const perfect = (spot: Parameters<typeof baselineChart>[0]): Painted => {
  const p: Painted = {}
  for (const c of allCells(baselineChart(spot))) { const a = mainAction(c); if (a !== 'fold') p[c.cls] = a }
  return p
}

describe('range lab', () => {
  it('a perfect paint scores 100% for every spot', () => {
    for (const s of SPOTS) expect(scorePaint(baselineChart(s.id), perfect(s.id)).pct).toBe(100)
  })
  it('an empty paint scores roughly the fold share', () => {
    const ch = baselineChart('btn-open')
    const sc = scorePaint(ch, {})
    expect(sc.pct).toBeGreaterThan(20)
    expect(sc.pct).toBeLessThan(60)
    expect(sc.missed.length).toBeGreaterThan(0)
  })
  it('waffle has 100 squares and ladder/family rules exist', () => {
    const ch = baselineChart('btn-open')
    expect(waffle(totals(ch))).toHaveLength(100)
    expect(ladder(ch).length).toBeGreaterThan(5)
    expect(familyRules(ch).length).toBe(9)
  })
  it('Leitner schedule moves up on good recall and down on poor', () => {
    const a = afterAttempt(undefined, 95, 0, '2026-01-01')
    expect(a.box).toBe(1)
    expect(isDue(a, '2026-01-01')).toBe(false)
    expect(isDue(a, '2026-01-02')).toBe(true)
    const b = afterAttempt(a, 50, 0, '2026-01-02')
    expect(b.box).toBeLessThan(a.box + 1)
  })
})
