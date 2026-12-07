// Shared progress state: persists to localStorage, counts ACTIVE study time (tab visible and the person
// interacted in the last minute) and awards XP. One instance for the whole app.
import { computed, reactive, ref, watch } from 'vue'
import { applyAward, categoryOf, dateKey, emptyDay, emptyProgress, levelOf, newBadges, streakOf, totalXp, GOAL_BONUS, goalMet } from '../engine/progress'
import type { AwardKind, BadgeDef, Progress } from '../engine/progress'

const KEY = 'hu-progress-v1'
const IDLE_SEC = 60

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>
      const base = emptyProgress()
      return { ...base, ...p, totals: { ...base.totals, ...(p.totals ?? {}) }, days: p.days ?? {}, badges: p.badges ?? {}, bonusDays: p.bonusDays ?? [] }
    }
  } catch { /* corrupt or blocked storage: start fresh */ }
  return emptyProgress()
}

const progress = reactive<Progress>(load())
const toasts = ref<{ id: number; text: string; kind: 'badge' | 'level' | 'goal' }[]>([])
let toastId = 0
let lastInput = Date.now()
let started = false
let currentTab = 'home'
let lastLevel = levelOf(totalXp(progress)).level

watch(progress, () => { try { localStorage.setItem(KEY, JSON.stringify(progress)) } catch { /* ignore */ } }, { deep: true })

function toast(text: string, kind: 'badge' | 'level' | 'goal') {
  const id = ++toastId
  toasts.value = [...toasts.value, { id, text, kind }]
  setTimeout(() => { toasts.value = toasts.value.filter((t) => t.id !== id) }, 5000)
}

/** Check for a finished daily goal, a level-up and new badges after any change. */
function settle() {
  const day = dateKey()
  if (goalMet(progress, day) && !progress.bonusDays.includes(day)) { progress.bonusDays.push(day); toast(`Daily goal reached! +${GOAL_BONUS} XP`, 'goal') }
  const lv = levelOf(totalXp(progress)).level
  if (lv > lastLevel) toast(`Level ${lv}`, 'level')
  lastLevel = lv
  for (const b of newBadges(progress, day)) { progress.badges[b.id] = day; toast(`Badge: ${b.title}`, 'badge') }
}

function award(kind: AwardKind, detail: string | number | boolean) {
  applyAward(progress, kind, detail, dateKey())
  settle()
}

function tick() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  if (Date.now() - lastInput > IDLE_SEC * 1000) return
  const day = dateKey()
  const d = (progress.days[day] ??= emptyDay())
  d.sec[categoryOf(currentTab)]++
  const total = d.sec.play + d.sec.drill + d.sec.learn + d.sec.review + d.sec.other
  if (total % 20 === 0) settle() // re-check the goal, level and badges every 20 s
}

function start() {
  if (started || typeof window === 'undefined') return
  started = true
  const mark = () => { lastInput = Date.now() }
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'mousemove']) window.addEventListener(ev, mark, { passive: true })
  setInterval(tick, 1000)
}

export function useProgress() {
  start()
  const today = computed(() => dateKey())
  const streak = computed(() => streakOf(progress, today.value))
  const level = computed(() => levelOf(totalXp(progress)))
  return {
    progress, toasts, today, streak, level,
    xp: computed(() => totalXp(progress)),
    award,
    setTab: (t: string) => { currentTab = t; lastInput = Date.now() },
    setGoal: (m: number) => { progress.goalMin = m },
    earned: computed<string[]>(() => Object.keys(progress.badges)),
    reset: () => { Object.assign(progress, emptyProgress()); lastLevel = 1 },
  }
}
export type { BadgeDef }
