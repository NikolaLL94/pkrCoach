// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import HhReview from './HhReview.vue'

const TXT = `CoinPoker Hand #901: NLH (50/100/0) 2026/11/28 12:00:01 CET
Tournament 'T' '1' 3-max Seat #1 is the button
Seat 1: A (10,000 in chips)
Seat 2: B (10,000 in chips)
Seat 3: Hero (10,000 in chips)
B: posts small blind 50
Hero: posts big blind 100
*** HOLE CARDS ***
Dealt to A
Dealt to B
Dealt to Hero [Ks 5d]
A: raises 100 to 200
B: folds
Hero: calls 100
*** FLOP *** [Kh 8c 3d]
Hero: checks
A: bets 200
Hero: calls 200
*** TURN *** [Kh 8c 3d] [2s]
Hero: checks
A: checks
*** RIVER *** [Kh 8c 3d 2s] [9h]
Hero: checks
A: bets 600
Hero: calls 600
*** SHOWDOWN ***
Hero: shows [Ks 5d] (One Pair)
A: shows [Kc Ad] (One Pair)
A collected 2,050 from pot
*** SUMMARY ***
Total pot 2,050
`
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('hand replay in the importer', () => {
  it('lists graded hands, opens a replay and steps through it', async () => {
    const w = mount(HhReview)
    await w.find('textarea').setValue(TXT)
    await w.find('button.primary').trigger('click')
    await wait(50)
    expect(w.find('.replay').exists()).toBe(true)
    expect(w.findAll('.hlist button').length).toBeGreaterThan(0)
    expect(w.find('.hlist .chip').text()).toBe('Wrong')
    const now = () => w.find('.now').text()
    const first = now()
    await w.find('button[aria-label="Forward one step"]').trigger('click')
    expect(now()).not.toBe(first)
    await w.findAll('button').find((b) => b.text() === 'My next decision')!.trigger('click')
    expect(w.find('.notes').exists() || w.find('.now.me').exists()).toBe(true)
    await w.find('button[aria-label="Last step"]').trigger('click')
    expect(w.findAll('.board .pc:not(.empty)')).toHaveLength(5)
    // filter to good hands: none in this file
    await w.findAll('.filters button').find((b) => b.text().startsWith('Good'))!.trigger('click')
    expect(w.text()).toContain('No hands in this group')
    w.unmount()
  })
})
