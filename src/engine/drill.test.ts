import { describe, it, expect } from 'vitest'
import { mulberry32 } from './cards'
import { CATEGORIES, grade, makeQuestionFor, nextQuestion, pickCategory } from './drill'
import type { DrillMap } from './drill'
import { allMemoItems, memoSections } from './memorize'

describe('drill', () => {
  it('every category makes valid questions with one correct, distinct options', () => {
    const rng = mulberry32(4)
    for (const c of CATEGORIES) {
      for (let i = 0; i < 60; i++) {
        const q = makeQuestionFor(rng, c.id)
        expect(q.options.length).toBeGreaterThanOrEqual(2)
        expect(new Set(q.options).size).toBe(q.options.length)
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(q.options.length)
        expect(JSON.stringify(q)).not.toMatch(/NaN|undefined|Infinity/)
      }
    }
  })
  it('price answers are correct', () => {
    const rng = mulberry32(1)
    for (let i = 0; i < 40; i++) {
      const q = makeQuestionFor(rng, 'price')
      if (q.prompt.includes('half') || q.prompt.includes('1/2')) expect(q.options[q.answer]).toBe('25%')
      if (q.prompt.includes('pot-size')) expect(q.options[q.answer]).toBe('33%')
    }
  })
  it('missed categories come back more often', () => {
    let map: DrillMap = {}
    for (const c of CATEGORIES) for (let i = 0; i < 4; i++) map = grade(map, c.id, true)
    map = grade(map, 'spr', false)
    const rng = mulberry32(9)
    let hits = 0
    for (let i = 0; i < 400; i++) if (pickCategory(rng, map) === 'spr') hits++
    expect(hits).toBeGreaterThan(400 / CATEGORIES.length)
    expect(nextQuestion(rng, map, 'spr').cat).not.toBe('spr')
  })
})

describe('memorize', () => {
  it('has unique ids and no broken text', () => {
    const items = allMemoItems()
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
    expect(memoSections().length).toBeGreaterThan(5)
    expect(JSON.stringify(items)).not.toMatch(/NaN|undefined|Infinity/)
  })
})
