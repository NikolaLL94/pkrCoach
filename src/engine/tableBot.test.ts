import { describe, expect, it } from 'vitest'
import { mulberry32 } from './cards'
import { STYLES } from './styles'
import { applyTable, newTableHand } from './table'
import { botAction } from './tableBot'

describe('table bots', () => {
  it('play complete hands at every table size and keep chips conserved', () => {
    const r = mulberry32(11)
    for (let i = 0; i < 120; i++) {
      const n = 2 + (i % 5)
      const stacks = Array.from({ length: n }, () => [1000, 2000, 5000, 10000][Math.floor(r() * 4)]!)
      let s = newTableHand({ id: i, button: i % n, stacks, sb: 50, bb: 100, rng: r, names: stacks.map((_, k) => 'B' + k) })
      let g = 0
      while (!s.finished && g++ < 300) s = applyTable(s, botAction(s, s.toAct!, STYLES[Math.floor(r() * STYLES.length)]!, r))
      expect(s.finished).toBe(true)
      expect(s.result!.net.reduce((a, b) => a + b, 0)).toBe(0)
    }
  })
  it('opens more hands from the button than from UTG', () => {
    const r = mulberry32(5)
    const reg = STYLES.find((x) => x.id === 'reg')!
    const rate = (btn: number) => {
      let raises = 0
      const N = 300
      for (let i = 0; i < N; i++) {
        let s = newTableHand({ id: i, button: btn, stacks: Array(6).fill(10000), sb: 50, bb: 100, rng: r, names: ['a', 'b', 'c', 'd', 'e', 'f'] })
        // fold around to the seat we measure: UTG when btn=5; BTN when button is 2 (UTG=5)
        const target = btn === 5 ? 2 : btn
        while (s.toAct !== target) s = applyTable(s, { type: 'fold' })
        if (botAction(s, target, reg, r).type === 'raise') raises++
      }
      return raises / N
    }
    expect(rate(2)).toBeGreaterThan(rate(5) + 0.1)
  })
})
