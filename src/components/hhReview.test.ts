// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import HhReview from './HhReview.vue'

const hand = `CoinPoker Hand #1: NLH (500/1000/125) 2026/11/28 12:00:01 CET
Tournament 'Test' '1' 7-max Seat #3 is the button
Seat 1: A (20,000 in chips)
Seat 2: B (20,000 in chips)
Seat 3: C (20,000 in chips)
Seat 4: D (20,000 in chips)
Seat 5: E (20,000 in chips)
Seat 6: Hero (8,500 in chips)
D: posts small blind 500
E: posts big blind 1000
*** HOLE CARDS ***
Dealt to Hero [Ad 4c]
Hero: calls 1000
A: folds
B: folds
C: folds
D: folds
E: checks
*** SUMMARY ***`

describe('HhReview', () => {
  it('analyses pasted text and shows a finding', async () => {
    const w = mount(HhReview)
    await w.find('textarea').setValue(hand)
    await w.find('button.primary').trigger('click')
    await new Promise((r) => setTimeout(r, 20))
    expect(w.text()).toContain('Open-limping')
  })
  it('warns on junk input', async () => {
    const w = mount(HhReview)
    await w.find('textarea').setValue('nothing here')
    await w.find('button.primary').trigger('click')
    await new Promise((r) => setTimeout(r, 20))
    expect(w.text()).toContain('No hands found')
  })
})
