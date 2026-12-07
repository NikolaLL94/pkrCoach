import { describe, it, expect } from 'vitest'
import { computeStats } from './stats'
import { buildReport } from './report'

describe('coach report', () => {
  it('handles an empty history', () => {
    const r = buildReport(computeStats([]))
    expect(r.grade).toBe('-')
    expect(r.benchmarks.every((b) => b.flag === 'n/a')).toBe(true)
    expect(r.plan.length).toBeGreaterThan(0)
  })
})
