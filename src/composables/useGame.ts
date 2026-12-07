import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue'
import type { Action, HandState, Seat } from '../engine/game'
import { applyAction, legalActions, newHand, other, potTotal } from '../engine/game'
import { chooseAction } from '../engine/ai'
import type { Analysis } from '../engine/coach'
import { useProgress } from './useProgress'
import { analyzeDecision } from '../engine/coach'
import type { HandRecord } from '../engine/record'
import { buildRecord, HERO, VILLAIN } from '../engine/record'
import type { Settings } from '../engine/storage'
import { clearHands, deleteHand, importHands, loadAllHands, loadSettings, saveHand, saveSettings } from '../engine/storage'
import { getStyle } from '../engine/styles'
import { prizesFor } from '../engine/tournament'
import type { TournamentCtx } from '../engine/tournament'

export const DEPTH_PRESETS = [10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250]
const RANDOM_POOL = [20, 30, 40, 60, 80, 100, 150, 200]
// Heads-up sit&go style blind schedule (chips; the starting big blind is 100).
export const BLIND_LEVELS: [number, number][] = [
  [50, 100], [75, 150], [100, 200], [150, 300], [200, 400],
  [300, 600], [400, 800], [600, 1200], [800, 1600], [1000, 2000],
]

const rng = () => Math.random()
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const settings = reactive<Settings>(loadSettings())
watch(settings, () => saveSettings({ ...settings }), { deep: true })

const records = ref<HandRecord[]>([])
const loaded = ref(false)
const hand = shallowRef<HandState | null>(null)
const analyses = ref<Analysis[]>([])
const hint = shallowRef<Analysis | null>(null)
const hintLoading = ref(false)
const thinking = ref(false)
const busy = ref(false)
const boardShown = ref(0)
const showResult = ref(false)
const handNo = ref(0)
const buttonSeat = ref<Seat>(Math.random() < 0.5 ? 0 : 1)
const handStyleId = ref(settings.styleId)
const sessionStart = Date.now()

// match (freezeout) mode state
const matchStacks = ref<[number, number]>([settings.depthBB * 100, settings.depthBB * 100])
const matchHands = ref(0)
const matchOver = ref(false)

let handToken = 0

async function init(): Promise<void> {
  if (loaded.value) return
  try {
    records.value = await loadAllHands()
    handNo.value = records.value.reduce((m, r) => Math.max(m, r.handNo), 0)
  } catch (e) {
    console.error('Could not load hand history', e)
  }
  loaded.value = true
}

/** Tournament context for the coach (null in cash games). */
function tournamentCtx(): TournamentCtx | null {
  if (settings.gameMode !== 'match') return null
  const per = Math.max(1, settings.matchBlindHands)
  const idx = Math.min(BLIND_LEVELS.length - 1, Math.floor(matchHands.value / per))
  const [sb, bb] = BLIND_LEVELS[idx]!
  const next = idx + 1 < BLIND_LEVELS.length ? BLIND_LEVELS[idx + 1]! : null
  return {
    level: idx + 1,
    levels: BLIND_LEVELS.length,
    handsPerLevel: per,
    handsLeftInLevel: idx + 1 < BLIND_LEVELS.length ? per - (matchHands.value % per) : 999,
    sb, bb,
    nextSb: next ? next[0] : null,
    nextBb: next ? next[1] : null,
    heroChips: matchStacks.value[HERO],
    villainChips: matchStacks.value[1 - HERO],
    startBB: settings.depthBB,
    prizes: prizesFor(settings.prizeSplit),
    handsPlayed: matchHands.value,
  }
}

function blinds(): [number, number] {
  if (settings.gameMode !== 'match') return [50, 100]
  const lvl = Math.min(BLIND_LEVELS.length - 1, Math.floor(matchHands.value / Math.max(1, settings.matchBlindHands)))
  return BLIND_LEVELS[lvl]!
}

function newMatch(): void {
  matchStacks.value = [settings.depthBB * 100, settings.depthBB * 100]
  matchHands.value = 0
  matchOver.value = false
}

async function deal(): Promise<void> {
  if (busy.value) return
  if (hand.value && !hand.value.finished) return
  handToken++
  if (settings.gameMode === 'match' && matchOver.value) newMatch()
  const [sb, bb] = blinds()
  let stacks: [number, number]
  if (settings.gameMode === 'match') {
    stacks = [matchStacks.value[0], matchStacks.value[1]]
  } else {
    const depth = settings.randomDepth ? RANDOM_POOL[Math.floor(rng() * RANDOM_POOL.length)]! : settings.depthBB
    stacks = [depth * 100, depth * 100]
  }
  handNo.value++
  buttonSeat.value = other(buttonSeat.value)
  handStyleId.value = settings.styleId
  analyses.value = []
  hint.value = null
  showResult.value = false
  thinking.value = false
  hand.value = newHand({ handNo: handNo.value, button: buttonSeat.value, stacks, sb, bb, rng })
  afterChange()
}

function afterChange(): void {
  const s = hand.value
  if (!s) return
  if (!s.finished || s.runoutFrom === null) boardShown.value = s.board.length
  if (s.finished) {
    void finishHand()
    return
  }
  if (s.toAct === VILLAIN) scheduleVillain()
  else if (settings.hints) void computeHint()
}

function scheduleVillain(): void {
  thinking.value = true
  const token = handToken
  setTimeout(() => {
    if (token !== handToken) return
    const s = hand.value
    if (!s || s.finished || s.toAct !== VILLAIN) {
      thinking.value = false
      return
    }
    let act: Action
    try {
      act = chooseAction(s, VILLAIN, getStyle(handStyleId.value), rng)
    } catch (e) {
      console.error('AI failed, using fallback', e)
      const la = legalActions(s)!
      act = la.canCheck ? { type: 'check' } : { type: 'fold' }
    }
    hand.value = applyAction(s, act)
    thinking.value = false
    afterChange()
  }, 550 + Math.random() * 650)
}

async function heroAct(action: Action): Promise<void> {
  const snap = hand.value
  if (!snap || snap.finished || snap.toAct !== HERO || busy.value) return
  busy.value = true
  const token = handToken
  hint.value = null
  try {
    hand.value = applyAction(snap, action)
  } catch (e) {
    console.error(e)
    busy.value = false
    return
  }
  await nextTick()
  await sleep(20) // let the UI paint the action before the (CPU-heavy) analysis
  if (token !== handToken) {
    busy.value = false
    return
  }
  try {
    const an = analyzeDecision(snap, action, rng, { styleId: handStyleId.value, tournament: tournamentCtx() })
    analyses.value = [...analyses.value, an]
    useProgress().award('decision', an.verdict)
  } catch (e) {
    console.error('Coach failed', e)
  }
  busy.value = false
  afterChange()
}

async function computeHint(): Promise<void> {
  const s = hand.value
  if (!s || s.finished || s.toAct !== HERO) return
  hintLoading.value = true
  await nextTick()
  await sleep(20)
  if (hand.value !== s) {
    hintLoading.value = false
    return
  }
  try {
    hint.value = analyzeDecision(s, null, rng, { styleId: handStyleId.value, tournament: tournamentCtx() })
  } catch (e) {
    console.error('Hint failed', e)
  }
  hintLoading.value = false
}

async function finishHand(): Promise<void> {
  const s = hand.value!
  const token = handToken
  if (s.runoutFrom !== null) {
    boardShown.value = s.runoutFrom
    await sleep(700)
    const steps = s.runoutFrom === 0 ? [3, 4, 5] : s.runoutFrom === 3 ? [4, 5] : [5]
    for (const n of steps) {
      if (token !== handToken) return
      boardShown.value = n
      await sleep(900)
    }
  }
  if (token !== handToken) return
  boardShown.value = s.board.length
  showResult.value = true

  const rec = buildRecord(s, { gameMode: settings.gameMode, styleId: handStyleId.value }, analyses.value, rng)
  records.value = [...records.value, rec]
  try {
    await saveHand(rec)
  } catch (e) {
    console.error('Could not save hand', e)
  }
  if (settings.gameMode === 'match') {
    matchStacks.value = [s.players[0].stack, s.players[1].stack]
    matchHands.value++
    if (s.players[0].stack <= 0 || s.players[1].stack <= 0) matchOver.value = true
  }
  if (settings.autoDeal && !matchOver.value) {
    await sleep(2200)
    if (token === handToken && hand.value?.finished) void deal()
  }
}

async function removeHand(id: string): Promise<void> {
  await deleteHand(id)
  records.value = records.value.filter((r) => r.id !== id)
}

async function resetAll(): Promise<void> {
  await clearHands()
  records.value = []
  handToken++
  hand.value = null
  analyses.value = []
  hint.value = null
  handNo.value = 0
  newMatch()
}

async function importFromJSON(text: string): Promise<number> {
  const data = JSON.parse(text) as HandRecord[]
  if (!Array.isArray(data)) throw new Error('Expected a JSON array of hands')
  const n = await importHands(data)
  records.value = await loadAllHands()
  handNo.value = records.value.reduce((m, r) => Math.max(m, r.handNo), handNo.value)
  return n
}

const legal = computed(() => {
  const s = hand.value
  return s && !s.finished && s.toAct === HERO ? legalActions(s) : null
})
const pot = computed(() => (hand.value ? potTotal(hand.value) : 0))
const sessionRecords = computed(() => records.value.filter((r) => r.ts >= sessionStart))
const villainRevealed = computed(
  () => !!hand.value?.finished && hand.value.result?.reason === 'showdown' && showResult.value,
)
const currentBB = computed(() => hand.value?.bb ?? blinds()[1])

export function useGame() {
  return {
    settings, records, sessionRecords, loaded, hand, analyses, hint, hintLoading, thinking, busy, boardShown,
    showResult, handNo, buttonSeat, handStyleId, matchStacks, matchHands, matchOver, legal, pot, villainRevealed,
    currentBB, init, deal, heroAct, computeHint, newMatch, removeHand, resetAll, importFromJSON, blinds, tournamentCtx,
  }
}
