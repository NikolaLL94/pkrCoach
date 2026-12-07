// Gamification and daily-habit tracking: active study time, XP, levels, streaks, badges and a
// 30-minute daily menu. Pure functions over a plain `Progress` object so they are easy to test.
// Dates are LOCAL calendar days (YYYY-MM-DD), not UTC, so a session at 00:30 counts for the right day.

export type Category = 'drill' | 'learn' | 'play' | 'review' | 'other'
export interface DayLog { sec: Record<Category, number>; xp: number }
export interface Totals { decisions: number; best: number; mistakes: number; drills: number; drillRight: number; ranges: number; ranges90: number; scenarios: number; lessons: number; tasks: number }
export interface Progress {
  v: 1
  goalMin: number
  days: Record<string, DayLog>
  totals: Totals
  badges: Record<string, string> // badge id -> date earned
  bonusDays: string[] // days whose daily-goal bonus was paid
  xpEvents: number // XP from events (time XP is derived from seconds)
}

export const CATEGORIES: Category[] = ['drill', 'learn', 'play', 'review', 'other']
export const emptyDay = (): DayLog => ({ sec: { drill: 0, learn: 0, play: 0, review: 0, other: 0 }, xp: 0 })
export const emptyTotals = (): Totals => ({ decisions: 0, best: 0, mistakes: 0, drills: 0, drillRight: 0, ranges: 0, ranges90: 0, scenarios: 0, lessons: 0, tasks: 0 })
export const emptyProgress = (): Progress => ({ v: 1, goalMin: 30, days: {}, totals: emptyTotals(), badges: {}, bonusDays: [], xpEvents: 0 })

export const dateKey = (d: Date = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (key: string, n: number): string => { const [y, m, d] = key.split('-').map(Number) as [number, number, number]; return dateKey(new Date(y, m - 1, d + n)) }

/** Which part of the habit does time spent on a screen count towards? */
export const TAB_CATEGORY: Record<string, Category> = {
  ranges: 'drill', memo: 'drill', train: 'drill', labs: 'drill',
  course: 'learn', learn: 'learn', sessions: 'learn', micros: 'learn', plan: 'learn',
  table: 'play', table6: 'play', online: 'play',
  study: 'review', import: 'review', stats: 'review', history: 'review', scenarios: 'review',
}
export const categoryOf = (tab: string): Category => TAB_CATEGORY[tab] ?? 'other'

// ------------------------------------------------------------------------------------------- XP
export type AwardKind = 'decision' | 'drill' | 'range' | 'scenario' | 'lesson' | 'task'
export function xpFor(kind: AwardKind, detail: string | number | boolean): number {
  switch (kind) {
    case 'decision': return detail === 'best' ? 3 : detail === 'good' ? 2 : 1 // mistakes still teach, so they still earn 1
    case 'drill': return detail ? 2 : 1
    case 'range': return Number(detail) >= 90 ? 12 : Number(detail) >= 70 ? 8 : 4
    case 'scenario': return detail ? 3 : 1
    case 'lesson': return 10
    case 'task': return 10
  }
}
export const GOAL_BONUS = 25
/** 2 XP for every full minute of active study. */
export const timeXp = (sec: number): number => Math.floor(sec / 60) * 2

export function applyAward(p: Progress, kind: AwardKind, detail: string | number | boolean, day: string): number {
  const xp = xpFor(kind, detail)
  const d = (p.days[day] ??= emptyDay())
  d.xp += xp
  p.xpEvents += xp
  const t = p.totals
  if (kind === 'decision') { t.decisions++; if (detail === 'best') t.best++; if (detail === 'mistake' || detail === 'blunder') t.mistakes++ }
  else if (kind === 'drill') { t.drills++; if (detail) t.drillRight++ }
  else if (kind === 'range') { t.ranges++; if (Number(detail) >= 90) t.ranges90++ }
  else if (kind === 'scenario') t.scenarios++
  else if (kind === 'lesson') t.lessons++
  else t.tasks++
  return xp
}

export const totalSeconds = (p: Progress, cat?: Category): number => Object.values(p.days).reduce((a, d) => a + (cat ? d.sec[cat] : CATEGORIES.reduce((s, c) => s + d.sec[c], 0)), 0)
export const secondsOn = (p: Progress, day: string): number => { const d = p.days[day]; return d ? CATEGORIES.reduce((s, c) => s + d.sec[c], 0) : 0 }
export const totalXp = (p: Progress): number => p.xpEvents + timeXp(totalSeconds(p)) + p.bonusDays.length * GOAL_BONUS

// ---------------------------------------------------------------------------------------- levels
/** Total XP needed to reach level n: 0, 100, 300, 600, 1000, ... (50 * n * (n - 1)). */
export const xpForLevel = (n: number): number => 50 * n * (n - 1)
export function levelOf(xp: number): { level: number; into: number; need: number; pct: number } {
  let level = 1
  while (xp >= xpForLevel(level + 1)) level++
  const base = xpForLevel(level)
  const need = xpForLevel(level + 1) - base
  return { level, into: xp - base, need, pct: Math.floor(((xp - base) / need) * 100) }
}
const TITLES: [number, string][] = [[1, 'Fish'], [3, 'Recreational'], [5, 'Break-even'], [8, 'Micro grinder'], [12, 'Regular'], [16, 'Strong reg'], [20, 'Shark']]
export const titleOf = (level: number): string => [...TITLES].reverse().find(([l]) => level >= l)![1]

// ---------------------------------------------------------------------------------------- streaks
export const goalMet = (p: Progress, day: string): boolean => secondsOn(p, day) >= p.goalMin * 60
/**
 * Consecutive days that reached the daily goal. Today does not break the streak while it is still in
 * progress. One rest day is forgiven in any 7-day span (real life happens); it does not add to the count.
 */
export function streakOf(p: Progress, today: string): { current: number; best: number; todayDone: boolean } {
  const todayDone = goalMet(p, today)
  const keys = Object.keys(p.days).sort()
  const walk = (from: string): number => {
    let n = 0
    let lastRest = ''
    let day = from
    for (let guard = 0; guard < 4000; guard++) {
      if (goalMet(p, day)) n++
      else if (!lastRest || day < addDays(lastRest, -6)) {
        // forgive a rest day, but only if the streak continues behind it
        if (!goalMet(p, addDays(day, -1))) break
        lastRest = day
      } else break
      day = addDays(day, -1)
    }
    return n
  }
  const start = todayDone ? today : addDays(today, -1)
  const current = walk(start)
  let best = current
  for (const k of keys) if (goalMet(p, k)) best = Math.max(best, walk(k))
  return { current, best, todayDone }
}
export const weekDays = (today: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))

// ------------------------------------------------------------------------------------------ badges
export interface BadgeDef { id: string; title: string; desc: string; icon: string; test: (p: Progress, today: string) => boolean }
export const BADGES: BadgeDef[] = [
  { id: 'first-day', icon: '1', title: 'First goal', desc: 'Reach your daily study goal once.', test: (p, t) => Object.keys(p.days).some((d) => goalMet(p, d)) || goalMet(p, t) },
  { id: 'streak-3', icon: '3', title: 'Three in a row', desc: 'A 3-day streak.', test: (p, t) => streakOf(p, t).best >= 3 },
  { id: 'streak-7', icon: '7', title: 'Full week', desc: 'A 7-day streak.', test: (p, t) => streakOf(p, t).best >= 7 },
  { id: 'streak-30', icon: '30', title: 'Habit formed', desc: 'A 30-day streak.', test: (p, t) => streakOf(p, t).best >= 30 },
  { id: 'dec-100', icon: '100', title: 'Hundred decisions', desc: 'Make 100 coached decisions at the tables.', test: (p) => p.totals.decisions >= 100 },
  { id: 'dec-1000', icon: '1k', title: 'Thousand decisions', desc: 'Make 1,000 coached decisions.', test: (p) => p.totals.decisions >= 1000 },
  { id: 'best-50', icon: '50', title: 'Sharp', desc: '50 decisions rated best.', test: (p) => p.totals.best >= 50 },
  { id: 'range-90', icon: 'R', title: 'Range reader', desc: 'Paint a range from memory with 90%+ accuracy.', test: (p) => p.totals.ranges90 >= 1 },
  { id: 'drill-100', icon: 'D', title: 'Drill sergeant', desc: 'Answer 100 drill questions.', test: (p) => p.totals.drills >= 100 },
  { id: 'scen-25', icon: 'E', title: 'Edge-case hunter', desc: 'Answer 25 edge-case scenarios.', test: (p) => p.totals.scenarios >= 25 },
  { id: 'lessons-10', icon: 'L', title: 'Student', desc: 'Finish 10 course lessons.', test: (p) => p.totals.lessons >= 10 },
  { id: 'hours-10', icon: '10h', title: 'Ten hours', desc: '10 hours of active study.', test: (p) => totalSeconds(p) >= 36000 },
  { id: 'hours-50', icon: '50h', title: 'Fifty hours', desc: '50 hours of active study.', test: (p) => totalSeconds(p) >= 180000 },
  { id: 'all-rounder', icon: 'A', title: 'All-rounder', desc: 'Spend 5+ minutes on drills, learning, play and review in one day.', test: (p) => Object.values(p.days).some((d) => (['drill', 'learn', 'play', 'review'] as Category[]).every((c) => d.sec[c] >= 300)) },
]
export function newBadges(p: Progress, today: string): BadgeDef[] {
  return BADGES.filter((b) => !p.badges[b.id] && b.test(p, today))
}

// ------------------------------------------------------------------------------------ daily menu
export interface Block { cat: Category; title: string; why: string; minutes: number; tab: string; cta: string }
export interface MenuCtx { rangesDue: number; topLeak?: string; nextLesson?: string; planDayTitle?: string | null }
/** A balanced session that scales with the goal: warm-up, learn, play, review (about 15 / 25 / 45 / 15 %). */
export function dailyMenu(goalMin: number, ctx: MenuCtx): Block[] {
  const split = [0.17, 0.23, 0.45, 0.15]
  const m = split.map((x) => Math.max(3, Math.round(goalMin * x)))
  m[2] = Math.max(3, goalMin - m[0]! - m[1]! - m[3]!) // make the total match the goal
  return [
    ctx.rangesDue > 0
      ? { cat: 'drill', title: `Review ${ctx.rangesDue} range${ctx.rangesDue > 1 ? 's' : ''} that are due`, why: 'Spaced repetition: reviewing just before you forget is the cheapest way to keep ranges in memory.', minutes: m[0]!, tab: 'ranges', cta: 'Open Range Lab' }
      : { cat: 'drill', title: 'Warm up with the quick drills', why: 'Pot odds, equity and preflop frequencies come back fast after a short retrieval drill.', minutes: m[0]!, tab: 'train', cta: 'Open Train' },
    ctx.planDayTitle
      ? { cat: 'learn', title: `Plan: ${ctx.planDayTitle}`, why: 'Your 30-day plan topic for today. Do the lesson part now and the practice part in the play block.', minutes: m[1]!, tab: 'plan', cta: 'Open plan' }
      : { cat: 'learn', title: ctx.nextLesson ? `Lesson: ${ctx.nextLesson}` : 'Study a concept', why: 'One new idea a day beats cramming. Learn it, then use it in the next block.', minutes: m[1]!, tab: 'course', cta: 'Open course' },
    { cat: 'play', title: ctx.topLeak ? `Play hands: fix "${ctx.topLeak}"` : 'Play hands with one goal', why: 'Pick ONE thing to focus on (a leak, a seat, a bet size). Volume with a single goal beats unfocused volume.', minutes: m[2]!, tab: 'table6', cta: 'Open 6-max table' },
    { cat: 'review', title: 'Review your mistakes', why: 'Look at the 2 or 3 costliest decisions and say what you would do instead. This is where most of the learning happens.', minutes: m[3]!, tab: 'scenarios', cta: 'Open edge cases' },
  ]
}
export const blockProgress = (p: Progress, day: string, b: Block): number => Math.min(1, (p.days[day]?.sec[b.cat] ?? 0) / (b.minutes * 60))
