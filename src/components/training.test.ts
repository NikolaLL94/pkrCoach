// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import HandExplorer from './HandExplorer.vue'
import TrainingView from './TrainingView.vue'

describe('HandExplorer', () => {
  it('explains A2o by default', () => {
    const w = mount(HandExplorer)
    expect(w.text()).toContain('31.8%')
    expect(w.text()).toContain('54.9%')
  })
})

describe('TrainingView', () => {
  it('shows the daily plan and switches to each trainer', async () => {
    const w = mount(TrainingView)
    expect(w.text()).toContain('Daily plan')
    expect(w.findAll('.block').length).toBe(6)
    const names = ['Preflop frequencies', 'Flop trainer', 'Equity sense']
    for (const n of names) {
      await w.findAll('.modes button').find((b) => b.text() === n)!.trigger('click')
      expect(w.findAll('.opts button').length).toBeGreaterThan(1)
    }
  })
  it('ticks a plan block', async () => {
    const w = mount(TrainingView)
    await w.find('.tick').trigger('click')
    expect(w.find('.block').classes()).toContain('ok')
  })
})
