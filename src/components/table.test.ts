// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TableView from './TableView.vue'
import { useGame } from '../composables/useGame'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('TableView', () => {
  it('shows a deal button, then fold/check/call/raise controls on the hero turn', async () => {
    const w = mount(TableView, { attachTo: document.body })
    expect(w.text()).toContain('Deal first hand')
    const g = useGame()
    // villain can fold preflop and end the hand, so deal until the hero actually has a decision
    for (let tries = 0; tries < 8 && !g.legal.value; tries++) {
      while (g.hand.value && g.hand.value.finished && !g.showResult.value) await wait(100)
      await g.deal()
      for (let i = 0; i < 30 && !g.legal.value && !g.hand.value?.finished; i++) await wait(100)
    }
    await w.vm.$nextTick()
    expect(g.legal.value).not.toBeNull()
    const buttons = w.findAll('button').map((b) => b.text())
    expect(buttons.some((t) => t.startsWith('Fold'))).toBe(true)
    expect(buttons.some((t) => t.startsWith('Call') || t.startsWith('Check'))).toBe(true)
  }, 20000)

  it('show/hide ranges button toggles a 169-cell chart and follows the player type', async () => {
    const w = mount(TableView, { attachTo: document.body })
    expect(w.find('.ranges').exists()).toBe(false)
    const btn = w.findAll('button').find((b) => b.text().includes('Show ranges'))!
    await btn.trigger('click')
    expect(w.find('.ranges').exists()).toBe(true)
    expect(w.findAll('.ranges .cell').length).toBe(169)
    expect(w.text()).toContain('Hide ranges')
    const selects = w.findAll('.ranges select')
    await selects[0]!.setValue('nit')
    const legendNit = w.find('.ranges .legend').text()
    await selects[0]!.setValue('maniac')
    const legendManiac = w.find('.ranges .legend').text()
    expect(legendNit).not.toBe(legendManiac)
    const shown = w.findAll('.ranges .cell').filter((c) => !c.classes().includes('out')).length
    expect(shown).toBeGreaterThan(100) // maniac opens ~100% of hands
    await w.findAll('button').find((b) => b.text().includes('Hide ranges'))!.trigger('click')
    expect(w.find('.ranges').exists()).toBe(false)
  })

  it('hint shows a how-to-calculate block with the real numbers on the hero turn', async () => {
    const w = mount(TableView, { attachTo: document.body })
    const g = useGame()
    for (let tries = 0; tries < 8 && !g.legal.value; tries++) {
      if (!g.hand.value || g.hand.value.finished) {
        while (g.hand.value && g.hand.value.finished && !g.showResult.value) await wait(100)
        await g.deal()
      }
      for (let i = 0; i < 30 && !g.legal.value && !g.hand.value?.finished; i++) await wait(100)
    }
    expect(g.legal.value).not.toBeNull()
    await g.computeHint()
    await w.vm.$nextTick()
    for (let i = 0; i < 30 && !g.hint.value; i++) await wait(100)
    await w.vm.$nextTick()
    expect(w.text()).toContain('How to work it out yourself')
    expect(w.text()).toContain('Why this is the recommendation')
    expect(w.findAll('.explain .steps li').length).toBeGreaterThanOrEqual(2)
  }, 30000)

  it('coach width buttons resize the coach column', async () => {
    const w = mount(TableView, { attachTo: document.body })
    const layout = w.find('.layout')
    const xl = w.findAll('.seg button').find((b) => b.text() === 'XL')!
    await xl.trigger('click')
    expect(layout.attributes('style')).toContain('760px')
    const normal = w.findAll('.seg button').find((b) => b.text().toLowerCase() === 'normal')!
    await normal.trigger('click')
    expect(layout.attributes('style')).toContain('400px')
    await w.findAll('.seg button').find((b) => b.text().toLowerCase() === 'wide')!.trigger('click')
    expect(layout.attributes('style')).toContain('580px')
  })

  it('range chart: strength view, per-cell top-% labels and the top-X% slider', async () => {
    const w = mount(TableView, { attachTo: document.body })
    await w.findAll('button').find((b) => b.text().includes('Show ranges'))!.trigger('click')
    expect(w.find('.ranges .ruler').exists()).toBe(true)
    expect(w.findAll('.ranges .ruler tbody tr').length).toBe(10)
    // numbers off by default, on after ticking the box
    expect(w.findAll('.ranges .cell small').length).toBe(0)
    await w.find('.ranges .chk input').setValue(true)
    expect(w.findAll('.ranges .cell small').length).toBe(169)
    // AA is the top 0.5%
    const aa = w.findAll('.ranges .cell').find((c) => c.text().startsWith('AA'))!
    expect(aa.text()).toContain('0.5')
    // strength view: every hand is coloured (nothing greyed out as fold)
    await w.findAll('.ranges .seg button').find((b) => b.text().includes('strength'))!.trigger('click')
    expect(w.findAll('.ranges .cell.out').length).toBe(0)
    // slider at 5% marks only a handful of cells, at 100% all of them
    const slider = w.find('.ranges input[type=range]')
    await slider.setValue('5')
    const few = w.findAll('.ranges .cell.cut').length
    await slider.setValue('100')
    expect(w.findAll('.ranges .cell.cut').length).toBe(169)
    expect(few).toBeGreaterThan(3)
    expect(few).toBeLessThan(25)
    expect(w.find('.ranges .slider-out').text()).toContain('1326')
  })
})
