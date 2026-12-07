// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DailyView from './DailyView.vue'
import { useProgress } from '../composables/useProgress'
import { secondsOn } from '../engine/progress'

describe('Daily 30', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('counts active time only, by screen, and stops when idle', () => {
    const p = useProgress()
    p.reset()
    p.setTab('table6')
    const base = secondsOn(p.progress, p.today.value)
    window.dispatchEvent(new Event('pointerdown'))
    vi.advanceTimersByTime(10_000)
    expect(secondsOn(p.progress, p.today.value) - base).toBeGreaterThanOrEqual(9)
    expect(p.progress.days[p.today.value]!.sec.play).toBeGreaterThanOrEqual(9)
    const before = secondsOn(p.progress, p.today.value)
    vi.advanceTimersByTime(120_000) // no input for 2 minutes: idle after the first minute
    expect(secondsOn(p.progress, p.today.value) - before).toBeLessThanOrEqual(61)
  })
  it('awards XP, levels up and pays the goal bonus once', () => {
    const p = useProgress()
    p.reset()
    for (let i = 0; i < 40; i++) p.award('decision', 'best')
    expect(p.xp.value).toBe(120)
    expect(p.level.value.level).toBe(2)
    p.setGoal(15)
    p.progress.days[p.today.value]!.sec.play += 15 * 60
    p.award('drill', true)
    p.award('drill', true)
    expect(p.progress.bonusDays.filter((d) => d === p.today.value)).toHaveLength(1)
  })
  it('renders the ring, session blocks, badges and the honest answer', () => {
    const p = useProgress(); p.reset()
    const w = mount(DailyView)
    expect(w.text()).toContain('minutes left today')
    expect(w.findAll('.blocks li')).toHaveLength(4)
    expect(w.text()).toContain('Is 30 minutes a day enough?')
    expect(w.findAll('.bd').length).toBeGreaterThan(10)
    w.unmount()
  })
})
