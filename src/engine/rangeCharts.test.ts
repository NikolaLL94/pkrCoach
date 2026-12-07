import { describe, it, expect } from 'vitest'
import { chartFor } from './rangeCharts'
import { STYLES, getStyle } from './styles'

describe('range charts', () => {
  it('grid is 13x13 with correct hand classes', () => {
    const c = chartFor(getStyle('reg'), 'btn-open')
    expect(c.rows.length).toBe(13)
    expect(c.rows.every((r) => r.length === 13)).toBe(true)
    expect(c.rows[0]![0]!.cls).toBe('AA')
    expect(c.rows[0]![1]!.cls).toBe('AKs')
    expect(c.rows[1]![0]!.cls).toBe('AKo')
    expect(c.rows[12]![12]!.cls).toBe('22')
    const all = new Set(c.rows.flat().map((x) => x.cls))
    expect(all.size).toBe(169)
  })

  it('opening percentage matches the style parameters', () => {
    for (const s of STYLES) {
      const c = chartFor(s, 'btn-open')
      expect(c.pct.raise).toBeCloseTo(s.open, 0)
      expect(c.pct.limp).toBeCloseTo(s.limp, 0)
    }
  })

  it('styles are ordered sensibly: nit tighter than reg tighter than maniac', () => {
    const open = (id: string) => chartFor(getStyle(id), 'btn-open').pct.raise
    expect(open('nit')).toBeLessThan(open('reg'))
    expect(open('reg')).toBeLessThan(open('lag'))
    expect(open('lag')).toBeLessThanOrEqual(open('maniac'))
    const threeBet = (id: string) => chartFor(getStyle(id), 'bb-vs-open').pct.raise
    expect(threeBet('nit')).toBeLessThan(threeBet('maniac'))
  })

  it('short-stack ranges widen as the stack gets shorter', () => {
    const reg = getStyle('reg')
    expect(chartFor(reg, 'short-push', 8).pct.raise).toBeGreaterThan(chartFor(reg, 'short-push', 15).pct.raise)
    expect(chartFor(reg, 'short-call', 8).pct.call).toBeGreaterThan(chartFor(reg, 'short-call', 15).pct.call)
  })

  it('premiums are always raised and trash is never in the range', () => {
    const c = chartFor(getStyle('nit'), 'btn-open')
    expect(c.rows[0]![0]!.raise).toBe(1) // AA
    expect(c.rows[12]![11]!.raise).toBe(0) // 32o region is the weakest
  })
})

import { classAtPct, classEndPct, classStartPct } from './ranges'
import { HAND_RANKING } from './rankings'
import { describeTop, percentileRuler } from './rangeCharts'

describe('percentile markers', () => {
  it('cumulative percent is monotonic and ends at 100', () => {
    const c = chartFor(getStyle('reg'), 'btn-open')
    const all = c.rows.flat()
    expect(Math.max(...all.map((x) => x.endPct))).toBeCloseTo(100, 5)
    const aa = all.find((x) => x.cls === 'AA')!
    expect(aa.startPct).toBe(0)
    expect(aa.endPct).toBeCloseTo((6 / 1326) * 100, 5)
    for (const x of all) {
      expect(x.endPct).toBeGreaterThan(x.startPct)
    }
    expect(classEndPct('AA')).toBeLessThan(classEndPct('KK'))
    expect(classStartPct('KK')).toBeCloseTo(classEndPct('AA'), 5)
  })

  it('ruler gives a concrete boundary hand for each 10%', () => {
    const r = percentileRuler(10)
    expect(r.length).toBe(10)
    expect(r[9]!.pct).toBe(100)
    expect(r[0]!.combos).toBe(133)
    // top 10% should include strong hands only, e.g. boundary is not a trash hand
    expect(HAND_RANKING.indexOf(r[0]!.boundary)).toBeLessThan(30) // within the best ~30 of 169 classes
    // boundaries get weaker as the percentage grows
    expect(classStartPct(r[0]!.boundary)).toBeLessThan(classStartPct(r[5]!.boundary))
    expect(classAtPct(100)).toBeTruthy()
  })

  it('describeTop lists pairs/suited/offsuit inside the cut', () => {
    const d = describeTop(5)
    expect(d.pairs).toContain('AA')
    expect(d.pairs).not.toContain('22')
    const all = describeTop(100)
    expect(all.pairs.split(' ').length).toBe(13)
    expect(all.suited.split(' ').length).toBe(78)
    expect(all.offsuit.split(' ').length).toBe(78)
  })
})

describe('range text and 4-bet spot', () => {
  it('writes compact notation', async () => {
    const { rangeText, chartFor, BASELINE } = await import('./rangeCharts')
    const c = chartFor(BASELINE, 'bb-vs-4bet')
    expect(rangeText(c, "raise")).toMatch(/[AKQJT98765432]{2}\+|AA/)
    const open = chartFor(BASELINE, 'btn-open')
    const t = rangeText(open, 'raise')
    expect(t).toMatch(/22\+/)
    expect(t).toMatch(/A2s\+/)
    expect(t).not.toMatch(/undefined|NaN/)
    expect(rangeText(chartFor(BASELINE, 'short-call', 10), 'raise')).toBe('-')
  })
})
