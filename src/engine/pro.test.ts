import { describe, it, expect } from 'vitest'
import { parseCards } from './cards'
import { boardTexture, isCloseSpot, mixFrequencies } from './pro'

const tex = (b: string) => boardTexture(parseCards(b))

describe('board texture', () => {
  it('classifies typical flops', () => {
    expect(tex('Kc7d2s').label).toBe('dry') // rainbow, disconnected
    expect(tex('Kh7h2c').label).toBe('semi-wet') // two-tone: flush draws exist
    expect(tex('9h8h7c').label).toBe('wet') // connected + two-tone
    expect(tex('Ah8h3h').label).toBe('wet') // monotone
    expect(tex('Kc7d7s').label).toBe('dry') // paired, rainbow
  })
  it('flags paired boards and gives sizing advice', () => {
    expect(tex('Kc7d7s').paired).toBe(true)
    expect(tex('Kc7d2s').paired).toBe(false)
    expect(tex('9h8h7c').sizing).toMatch(/larger|66/)
    expect(tex('Kc7d2s').sizing).toMatch(/small/)
  })
  it('handles turn and river boards', () => {
    expect(tex('Kc7d2s9h').summary).toContain('K-high')
    expect(tex('Kh7h2c9hJh').label).not.toBe('dry') // four to a flush on the river
    expect(tex('As2d3c4h5s').summary).toMatch(/connected/) // wheel
  })
})

describe('mixed strategies', () => {
  const close = [
    { label: 'Call', key: 'call', ev: 1.0 },
    { label: 'Raise', key: 'raise', ev: 0.95 },
    { label: 'Fold', key: 'fold', ev: 0 },
  ]
  it('a close spot is detected and frequencies roughly sum to 100', () => {
    expect(isCloseSpot(close, 10)).toBe(true)
    const m = mixFrequencies(close, 10)
    expect(m[0]!.key).toBe('call')
    expect(m.reduce((a, b) => a + b.pct, 0)).toBeGreaterThanOrEqual(95)
    expect(m.find((x) => x.key === 'fold')).toBeUndefined() // fold is far behind
  })
  it('a clear spot is not a mix', () => {
    expect(isCloseSpot([{ label: 'Call', key: 'call', ev: 2 }, { label: 'Fold', key: 'fold', ev: 0 }], 10)).toBe(false)
  })
})
