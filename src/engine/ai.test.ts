import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { applyAction, newHand } from './game'
import type { HandState, Seat } from './game'
import { chooseAction } from './ai'
import { STYLES } from './styles'

function playBotHand(seed: number, styleA: number, styleB: number, depthBB: number): HandState {
  const rng = mulberry32(seed)
  let s = newHand({ handNo: seed, button: (seed % 2) as Seat, stacks: [depthBB * 100, depthBB * 100], sb: 50, bb: 100, rng })
  let guard = 0
  while (!s.finished) {
    if (guard++ > 60) throw new Error('stuck hand')
    const seat = s.toAct!
    const style = STYLES[seat === 0 ? styleA : styleB]!
    s = applyAction(s, chooseAction(s, seat, style, rng))
  }
  return s
}

describe('opponent AI', () => {
  it('plays complete, legal hands for every style at several stack depths', () => {
    let hands = 0
    for (const depth of [8, 15, 30, 100, 200]) {
      for (let a = 0; a < STYLES.length; a++) {
        const b = (a + 1) % STYLES.length
        for (let i = 0; i < 6; i++) {
          const s = playBotHand(depth * 1000 + a * 100 + i, a, b, depth)
          expect(s.finished).toBe(true)
          expect(s.result!.net[0] + s.result!.net[1]).toBe(0)
          hands++
        }
      }
    }
    expect(hands).toBe(5 * STYLES.length * 6)
  }, 120000)

  it('style tendencies are ordered sensibly (VPIP / PFR)', () => {
    const stats: Record<string, { hands: number; vpip: number; pfr: number }> = {}
    const t0 = Date.now()
    let decisions = 0
    for (let a = 0; a < STYLES.length; a++) {
      const st = (stats[STYLES[a]!.id] = { hands: 0, vpip: 0, pfr: 0 })
      for (let i = 0; i < 40; i++) {
        const s = playBotHand(777000 + a * 1000 + i, a, 0, 100)
        decisions += s.actions.length
        const mine = s.actions.filter((x) => x.seat === 0 && x.street === 'preflop')
        st.hands++
        if (mine.some((x) => x.type === 'call' && x.amount > 0 || x.type === 'raise')) st.vpip++
        if (mine.some((x) => x.type === 'raise')) st.pfr++
      }
    }
    const ms = Date.now() - t0
    console.log(
      Object.entries(stats)
        .map(([k, v]) => `${k}: VPIP ${((v.vpip / v.hands) * 100).toFixed(0)} PFR ${((v.pfr / v.hands) * 100).toFixed(0)}`)
        .join(' | '),
      `| ${decisions} actions in ${ms}ms (${(ms / decisions).toFixed(1)}ms/action)`,
    )
    const pfr = (id: string) => stats[id]!.pfr / stats[id]!.hands
    expect(pfr('nit')).toBeLessThan(pfr('lag'))
    expect(pfr('lag')).toBeLessThanOrEqual(pfr('maniac') + 0.05)
  }, 180000)
})
