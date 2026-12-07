import { describe, expect, it } from 'vitest'
import { mulberry32 } from './cards'
import type { Action, HandState, Seat } from './game'
import { applyAction, legalActions, newHand } from './game'
import { countDecisions, publicView, rawFromState, replay } from './mp'

function randomHand(seed: number): HandState {
  const rng = mulberry32(seed)
  let s = newHand({ handNo: seed, button: (seed % 2) as Seat, stacks: [2000 + (seed % 7) * 500, 3500], sb: 50, bb: 100, rng })
  let guard = 0
  while (!s.finished && guard++ < 60) {
    const la = legalActions(s)!
    const r = rng()
    let a: Action
    if (la.canRaise && r < 0.3) a = { type: 'raise', to: la.minRaiseTo + Math.floor(rng() * (la.maxRaiseTo - la.minRaiseTo + 1)) }
    else if (la.canCheck) a = { type: 'check' }
    else if (r < 0.75 && la.canCall) a = { type: 'call' }
    else a = { type: 'fold' }
    s = applyAction(s, a)
  }
  return s
}

describe('online session helpers', () => {
  it('replay reproduces 200 random hands exactly (cards, actions, result)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = randomHand(seed)
      const raw = rawFromState(s)
      const { before, final } = replay(raw)
      expect(before.length, `seed ${seed}`).toBe(raw.actions.length)
      expect(final.result, `seed ${seed}`).toEqual(s.result)
      expect(final.board, `seed ${seed}`).toEqual(s.board)
      expect(final.actions, `seed ${seed}`).toEqual(s.actions)
      expect(raw.net[0] + raw.net[1]).toBe(0)
    }
  })
  it('never shows the opponent cards before a showdown and never sends the deck', () => {
    let hidden = 0
    for (let seed = 1; seed <= 60; seed++) {
      const s = randomHand(seed)
      for (const seat of [0, 1] as Seat[]) {
        const v = publicView(s, seat)
        expect(v.players[seat].hole).toEqual(s.players[seat].hole)
        const showdown = s.result?.reason === 'showdown'
        if (!showdown) {
          expect(v.players[1 - seat]!.hole).toBeNull()
          hidden++
        } else expect(v.players[1 - seat]!.hole).toEqual(s.players[1 - seat]!.hole)
        expect(JSON.stringify(v)).not.toContain('deck')
      }
    }
    expect(hidden).toBeGreaterThan(10)
    // mid-hand: the other player's cards are hidden
    const mid = newHand({ handNo: 1, button: 0, stacks: [5000, 5000], sb: 50, bb: 100, rng: mulberry32(3) })
    expect(publicView(mid, 0).players[1].hole).toBeNull()
  })
  it('counts decisions', () => {
    const raws = [randomHand(5), randomHand(6)].map(rawFromState)
    expect(countDecisions(raws)).toBe(raws[0]!.actions.length + raws[1]!.actions.length)
  })
})
