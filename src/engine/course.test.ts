import { describe, it, expect } from 'vitest'
import { allLessons, courseModules } from './course'

describe('course', () => {
  it('has the seven requested modules in order, plus the modern-play module', () => {
    const m = courseModules()
    expect(m.map((x) => x.title)).toEqual([
      'Preflop strategy', 'Postflop fundamentals', 'GTO and solver understanding', 'Poker mathematics', 'Advanced postflop', 'Hand reading', 'Exploitative poker', 'Modern play (solver era)',
    ])
    expect(m.map((x) => x.lessons.length)).toEqual([5, 6, 6, 6, 6, 4, 5, 5])
  })
  it('covers every requested topic', () => {
    const titles = allLessons().map((l) => l.title.toLowerCase()).join(' | ')
    for (const t of ['button opening', 'limping', 'big blind calling', '3-bet and 4-bet', 'adjustments', 'range advantage', 'nut advantage', 'board textures', 'continuation', 'check-raising', 'bet sizing',
      'gto principles', 'mixed strategies', 'equilibrium', 'indifference', 'exploitability', 'solver outputs', 'pot odds', 'equity calculations', 'expected value', 'minimum defence', 'fold equity', 'risk/reward',
      'turn and river', 'polarised', 'bluff selection', 'bluff-catching', 'blockers', 'triple-barrel', 'range construction', 'range narrowing', 'villain tendencies', 'population leaks',
      'identifying', 'adjusting frequencies', 'overfolding', 'sizing tells', 'player profiling']) expect(titles).toContain(t)
  })
  it('every lesson is complete and free of broken numbers', () => {
    const ls = allLessons()
    expect(new Set(ls.map((l) => l.id)).size).toBe(ls.length)
    for (const l of ls) {
      for (const k of ['summary', 'why', 'how', 'rule', 'practice'] as const) expect(l[k].length).toBeGreaterThan(10)
      expect(l.check.q.length).toBeGreaterThan(10)
      expect(l.check.a.length).toBeGreaterThan(3)
    }
    expect(JSON.stringify(ls)).not.toMatch(/NaN|undefined|Infinity|\[object/)
  })
  it('worked numbers in the text are right', () => {
    const text = JSON.stringify(allLessons())
    expect(text).toContain('57%') // fold equity needed for a 2.5bb open
    expect(text).toContain('4.84') // semi-bluff example
    expect(text).toContain('36% equity') // limp-then-raise price
  })
})
