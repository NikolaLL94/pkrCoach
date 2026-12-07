import { describe, expect, it } from 'vitest'
import { BADGES, addDays, applyAward, dailyMenu, emptyDay, emptyProgress, levelOf, newBadges, streakOf, titleOf, totalXp, xpForLevel } from './progress'
import type { Progress } from './progress'

const T = '2026-12-10'
const study = (p: Progress, day: string, min: number) => { (p.days[day] ??= emptyDay()).sec.play += min * 60 }

describe('levels', () => {
  it('thresholds grow and titles advance', () => {
    expect(xpForLevel(1)).toBe(0); expect(xpForLevel(2)).toBe(100); expect(xpForLevel(3)).toBe(300)
    expect(levelOf(0).level).toBe(1); expect(levelOf(99).level).toBe(1); expect(levelOf(100).level).toBe(2); expect(levelOf(299).pct).toBe(99)
    expect(titleOf(1)).toBe('Fish'); expect(titleOf(8)).toBe('Micro grinder'); expect(titleOf(25)).toBe('Shark')
  })
})
describe('xp', () => {
  it('pays more for better decisions but still rewards mistakes', () => {
    const p = emptyProgress()
    expect(applyAward(p, 'decision', 'best', T)).toBe(3)
    expect(applyAward(p, 'decision', 'mistake', T)).toBe(1)
    expect(p.totals.decisions).toBe(2); expect(p.totals.mistakes).toBe(1); expect(p.totals.best).toBe(1)
    expect(totalXp(p)).toBe(4)
  })
  it('counts active time (2 xp per full minute) and the daily-goal bonus', () => {
    const p = emptyProgress(); study(p, T, 10); p.bonusDays.push(T)
    expect(totalXp(p)).toBe(20 + 25)
  })
})
describe('streaks', () => {
  it('counts consecutive goal days; today in progress does not break it', () => {
    const p = emptyProgress()
    for (let i = 1; i <= 4; i++) study(p, addDays(T, -i), 30)
    expect(streakOf(p, T)).toMatchObject({ current: 4, todayDone: false })
    study(p, T, 30)
    expect(streakOf(p, T)).toMatchObject({ current: 5, todayDone: true })
  })
  it('a day under the goal does not count', () => {
    const p = emptyProgress(); study(p, addDays(T, -1), 29)
    expect(streakOf(p, T).current).toBe(0)
  })
  it('forgives one rest day per week but not two', () => {
    const p = emptyProgress()
    for (const i of [1, 2, 4, 5, 6]) study(p, addDays(T, -i), 30) // day -3 missed
    expect(streakOf(p, T).current).toBe(5)
    const q = emptyProgress()
    for (const i of [1, 4, 5, 6]) study(q, addDays(T, -i), 30) // days -2 and -3 missed
    expect(streakOf(q, T).current).toBe(1)
  })
  it('respects a different goal', () => {
    const p = emptyProgress(); p.goalMin = 15; study(p, T, 15)
    expect(streakOf(p, T).todayDone).toBe(true)
  })
})
describe('badges', () => {
  it('awards each badge once, from totals', () => {
    const p = emptyProgress()
    expect(newBadges(p, T)).toHaveLength(0)
    for (let i = 0; i < 100; i++) applyAward(p, 'decision', 'good', T)
    expect(newBadges(p, T).map((b) => b.id)).toContain('dec-100')
    p.badges['dec-100'] = T
    expect(newBadges(p, T).map((b) => b.id)).not.toContain('dec-100')
  })
  it('has unique ids', () => { expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length) })
})
describe('daily menu', () => {
  it('always adds up to the goal and has four blocks', () => {
    for (const g of [15, 30, 45, 60]) {
      const m = dailyMenu(g, { rangesDue: 0 })
      expect(m).toHaveLength(4)
      expect(m.reduce((a, b) => a + b.minutes, 0)).toBe(g)
    }
  })
  it('adapts to due ranges and the top leak', () => {
    const m = dailyMenu(30, { rangesDue: 3, topLeak: 'Overfolding postflop' })
    expect(m[0]!.tab).toBe('ranges'); expect(m[2]!.title).toContain('Overfolding')
  })
})
