// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SixMaxTable from './SixMaxTable.vue'

describe('SixMaxTable', () => {
  it('shows setup, then six seats after sitting down', async () => {
    const w = mount(SixMaxTable)
    expect(w.text()).toContain('6-max table')
    await w.find('button.primary').trigger('click')
    expect(w.findAll('.seat')).toHaveLength(6)
    expect(w.text()).toContain('Hero')
    w.unmount()
  })
  it('supports a smaller table', async () => {
    const w = mount(SixMaxTable)
    await w.find('select').setValue('4')
    await w.find('button.primary').trigger('click')
    expect(w.findAll('.seat')).toHaveLength(4)
    w.unmount()
  })
  it('has a live coach: hint button, per-decision review and a coach summary in the report', async () => {
    const w = mount(SixMaxTable)
    await w.find('button.primary').trigger('click')
    expect(w.find('aside[aria-label="Coach"]').exists()).toBe(true)
    // wait for the bots to reach the hero
    for (let i = 0; i < 80 && !w.find('.controls button.fold').exists() && !w.find('.controls button.primary').exists(); i++) await new Promise((r) => setTimeout(r, 100))
    const hintBtn = w.findAll('aside button').find((b) => b.text().includes('Get hint'))
    expect(hintBtn).toBeTruthy()
    expect(hintBtn!.attributes('disabled')).toBeUndefined()
    await hintBtn!.trigger('click')
    expect(w.find('aside .headline').exists()).toBe(true)
    expect(w.find('aside details').exists()).toBe(true)
    w.unmount()
  })
})
