// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PlanView from './PlanView.vue'
import ScenariosView from './ScenariosView.vue'
import { PLAN, currentDay } from '../engine/plan30'
import { SCENARIOS, TAG_LABEL, gradeScenario, isMulti, pickScenarios } from '../engine/scenarios'
import type { ScenarioTag } from '../engine/scenarios'
import { topicById } from '../engine/sessions'

describe('scenario bank', () => {
  it('is well formed', () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length)
    for (const s of SCENARIOS) {
      expect(s.options.filter((o) => o.ok).length, s.id).toBeGreaterThanOrEqual(1)
      expect(s.options.length, s.id).toBeGreaterThanOrEqual(3)
      expect(s.how.length, s.id).toBeGreaterThan(0)
      expect(TAG_LABEL[s.tag]).toBeTruthy()
    }
    for (const t of Object.keys(TAG_LABEL) as ScenarioTag[]) expect(SCENARIOS.filter((s) => s.tag === t).length, t).toBeGreaterThanOrEqual(3)
  })
  it('grades single and multi choice', () => {
    const single = SCENARIOS.find((s) => s.id === 'odds-overbet')!
    expect(isMulti(single)).toBe(false)
    expect(gradeScenario(single, [single.options.findIndex((o) => o.ok)])).toBe(true)
    expect(gradeScenario(single, [0])).toBe(false)
    const multi = SCENARIOS.find((s) => s.id === 'size-small-cbet')!
    const right = multi.options.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0)
    expect(isMulti(multi)).toBe(true)
    expect(gradeScenario(multi, right)).toBe(true)
    expect(gradeScenario(multi, right.slice(1))).toBe(false)
    expect(gradeScenario(multi, [...right, multi.options.findIndex((o) => !o.ok)])).toBe(false)
  })
  it('puts missed scenarios first in weak mode and unseen ones first otherwise', () => {
    const stats = { 'odds-mdf': { seen: 1, right: 0, last: false } }
    const weak = pickScenarios([], 1, stats, () => 0.5, true)
    expect(weak[0]!.id).toBe('odds-mdf')
    const stats2 = Object.fromEntries(SCENARIOS.slice(1).map((s) => [s.id, { seen: 1, right: 1, last: true }]))
    expect(pickScenarios([], 1, stats2, () => 0.5)[0]!.id).toBe(SCENARIOS[0]!.id)
  })
  it('key numbers are right', () => {
    const f = (id: string) => SCENARIOS.find((s) => s.id === id)!
    expect(f('odds-overbet').options.find((o) => o.ok)!.t).toBe('37.5%')
    expect(150 / (100 + 150 + 150)).toBeCloseTo(0.375)
    expect(2 / 6).toBeCloseTo(0.333, 2)
    expect(0.4 * 100 - 0.6 * 50).toBe(10)
    expect(100 / 150).toBeCloseTo(0.667, 2)
    expect(4200 / (300 + 600 + 150)).toBe(4)
    expect(1.5 / 2.5).toBe(0.6)
  })
})

describe('30-day plan', () => {
  it('has 30 consecutive days, valid references and sensible length', () => {
    expect(PLAN.map((d) => d.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1))
    const ids = PLAN.flatMap((d) => d.tasks.map((t) => t.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const d of PLAN) {
      for (const t of d.tasks) if (t.kind === 'session') expect(topicById(t.topic!), t.label).toBeTruthy()
      const pool = SCENARIOS.filter((s) => !d.check.tags.length || d.check.tags.includes(s.tag)).length
      expect(pool, `day ${d.day}`).toBeGreaterThanOrEqual(Math.min(d.check.n, 6))
      expect(d.tasks.reduce((a, t) => a + t.minutes, 0), `day ${d.day}`).toBeLessThanOrEqual(90)
    }
    expect(PLAN[29]!.check.pass).toBe(80)
  })
  it('computes the current day', () => {
    expect(currentDay(null)).toBe(0)
    expect(currentDay('2026-11-01', new Date('2026-11-01T10:00:00'))).toBe(1)
    expect(currentDay('2026-11-01', new Date('2026-11-04T10:00:00'))).toBe(4)
    expect(currentDay('2026-11-01', new Date('2027-03-01T10:00:00'))).toBe(30)
  })
})

describe('views', () => {
  it('plan starts and runs a checkpoint with a radio answer', async () => {
    const w = mount(PlanView)
    expect(w.text()).toContain('30 days to a stronger game')
    await w.find('button.primary').trigger('click')
    expect(w.findAll('.tile').length).toBe(30)
    await w.find('.check button.primary').trigger('click')
    expect(w.find('.runner').exists()).toBe(true)
    await w.find('.opt input').setValue(true)
    await w.find('.runner button.primary').trigger('click')
    expect(w.text()).toContain('Work it out yourself')
  })
  it('scenario page shows every topic', () => {
    const w = mount(ScenariosView)
    expect(w.findAll('.topic').length).toBe(Object.keys(TAG_LABEL).length)
  })
})
