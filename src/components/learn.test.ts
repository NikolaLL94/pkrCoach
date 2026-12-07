// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LearnView from './LearnView.vue'

describe('LearnView', () => {
  it('shows the worked pot-odds numbers and updates when inputs change', async () => {
    const w = mount(LearnView)
    const text = () => w.text().replace(/\s+/g, ' ')
    // defaults: pot 10, bet 5 -> pot now 15, pot after call 20, break-even 5/20 = 25%
    expect(text()).toContain('Pot now = 10 + 5 = 15')
    expect(text()).toContain('5 ÷ 20 = 25.0%')
    const inputs = w.findAll('section')[0]!.findAll('input')
    await inputs[1]!.setValue(10) // bet 10 into 10 -> pot odds 20 to 10, needs 10/30 = 33.3%
    expect(text()).toContain('10 ÷ 30 = 33.3%')
  })

  it('outs calculator uses the rule of 4 with the big-draw correction', async () => {
    const w = mount(LearnView)
    const text = () => w.text().replace(/\s+/g, ' ')
    // default 9 outs on the flop: 36 - 1 = 35 and exact 35%
    expect(text()).toContain('9 × 4 − 1 (big-draw correction) = 35%')
    expect(text()).toContain('= 35.0%')
  })

  it('SPR section gives a geometric size and no NaN anywhere', () => {
    const w = mount(LearnView)
    const t = w.text()
    expect(t).toContain('of the pot')
    expect(t).not.toMatch(/NaN|undefined|Infinity/)
  })
})
