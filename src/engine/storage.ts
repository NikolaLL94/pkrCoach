import type { TourneyEntry } from './mtt'
import { clear, createStore, del, get, set, setMany, values } from 'idb-keyval'
import type { HandRecord } from './record'

const handStore = createStore('poker-hu', 'hands')

/** Deep-copies to plain data: Vue reactive proxies cannot be structured-cloned by IndexedDB. */
function plain<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T
}

export async function saveHand(r: HandRecord): Promise<void> {
  await set(r.id, plain(r), handStore)
}

export async function loadAllHands(): Promise<HandRecord[]> {
  const all = (await values(handStore)) as HandRecord[]
  return all.sort((a, b) => a.ts - b.ts)
}

export async function deleteHand(id: string): Promise<void> {
  await del(id, handStore)
}

export async function clearHands(): Promise<void> {
  await clear(handStore)
}

export async function importHands(records: HandRecord[]): Promise<number> {
  const valid = records.filter((r) => r && typeof r.id === 'string' && Array.isArray(r.actions))
  await setMany(valid.map((r) => [r.id, plain(r)] as [string, HandRecord]), handStore)
  return valid.length
}

export async function hasHand(id: string): Promise<boolean> {
  return (await get(id, handStore)) !== undefined
}

export interface Settings {
  styleId: string
  gameMode: 'cash' | 'match'
  depthBB: number
  randomDepth: boolean
  hints: boolean
  autoDeal: boolean
  apiKey: string
  apiModel: string
  matchBlindHands: number
  coachWidth: 'normal' | 'wide' | 'xl'
  /** Prize structure for the tournament (match) format: 'wta' | '70-30' | '60-40'. */
  prizeSplit: string
  /** Ids of 'know by heart' items you marked as mastered. */
  mastered: string[]
  /** Spaced-repetition state per drill item. */
  drill: Record<string, { box: number; due: number; seen: number; right: number }>
  /** Leak tag you chose to work on this period ('' = none, the coach suggests your top leak). */
  focusLeak: string
  /** Timestamp when the focus was chosen (for the session review). */
  focusSince: number
  /** Hands you plan to play this session (0 = no goal). */
  sessionGoalHands: number
  /** Real-world tournament results logged by hand in the Labs tab. */
  tourneys: TourneyEntry[]
  /** Ids of course lessons you marked as learned. */
  courseDone: string[]
  sessions: { done: Record<string, string[]>; quiz: Record<string, number> }
  scenarios: Record<string, { seen: number; right: number; last: boolean }>
  rangeLab: Record<string, { box: number; due: string; best: number; last: number; attempts: number }>
  plan30: { start: string | null; done: Record<string, string[]>; checks: Record<string, number> }
  /** Today's training plan progress. */
  training: { date: string; done: string[] }
}

export const DEFAULT_SETTINGS: Settings = {
  styleId: 'reg',
  gameMode: 'cash',
  depthBB: 100,
  randomDepth: false,
  hints: false,
  autoDeal: false,
  apiKey: '',
  apiModel: 'claude-sonnet-5-5',
  matchBlindHands: 10,
  coachWidth: 'wide',
  prizeSplit: 'wta',
  mastered: [],
  drill: {},
  focusLeak: '',
  focusSince: 0,
  sessionGoalHands: 0,
  tourneys: [],
  courseDone: [],
  sessions: { done: {}, quiz: {} },
  scenarios: {},
  rangeLab: {},
  plan30: { start: null, done: {}, checks: {} },
  training: { date: '', done: [] },
}

const SETTINGS_KEY = 'poker-hu-settings'

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  } catch {
    /* ignore */
  }
}
