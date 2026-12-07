<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { useProgress } from '../composables/useProgress'
import { CATEGORIES, grade } from '../engine/drill'
import type { GoTab } from '../engine/course'
import { allLessons } from '../engine/course'
import { HAND_EQUITY } from '../engine/rankings'
import { LEAK_INFO, computeStats } from '../engine/stats'
import { dailyPlan, gradeMix, makeEquityGuess, makeFlopSpot, makeMixQuestion, mixExplain } from '../engine/training'
import type { EquityGuess, FlopAnswer, FlopSpot, MixQuestion } from '../engine/training'
import PlayingCard from './PlayingCard.vue'

const emit = defineEmits<{ (e: 'go', tab: GoTab | 'train' | 'course'): void }>()
const g = useGame()
const s = g.settings
const mode = ref<'plan' | 'mix' | 'flop' | 'eq'>('plan')

const today = () => new Date().toISOString().slice(0, 10)
const doneToday = computed(() => new Set(s.training.date === today() ? s.training.done : []))
function toggleBlock(id: string) {
  const cur = new Set(doneToday.value)
  if (cur.has(id)) cur.delete(id)
  else cur.add(id)
  s.training = { date: today(), done: [...cur] }
}

// ---- plan
const minutes = ref(60)
const weakDrill = computed(() => {
  const rows = CATEGORIES.map((c) => ({ c, d: s.drill[c.id] })).filter((x) => x.d && x.d.seen >= 3)
  rows.sort((a, b) => a.d!.right / a.d!.seen - b.d!.right / b.d!.seen)
  return rows[0]?.c.label ?? null
})
const focusTitle = computed(() => {
  const tag = s.focusLeak || computeStats(g.records.value).leaks[0]?.tag || ''
  return tag ? (LEAK_INFO[tag]?.title ?? tag) : null
})
const nextLesson = computed(() => allLessons().find((l) => !s.courseDone.includes(l.id))?.title ?? null)
const plan = computed(() => dailyPlan({ minutes: minutes.value, weakDrill: weakDrill.value, focusLeak: focusTitle.value, nextLesson: nextLesson.value }))
const planDone = computed(() => plan.value.filter((b) => doneToday.value.has(b.id)).length)

// ---- shared scoring in the saved drill map
function record(cat: string, ok: boolean) {
  s.drill = grade(s.drill, cat, ok)
  useProgress().award('drill', ok)
}
const acc = (cat: string) => {
  const d = s.drill[cat]
  return d && d.seen ? `${d.right}/${d.seen} (${Math.round((d.right / d.seen) * 100)}%)` : 'no answers yet'
}

// ---- preflop mix
const mq = ref<MixQuestion | null>(null)
const mPick = ref<number | null>(null)
function nextMix() {
  mq.value = makeMixQuestion(Math.random)
  mPick.value = null
}
function pickMix(i: number) {
  if (mPick.value !== null || !mq.value) return
  mPick.value = i
  record('train-mix', gradeMix(mq.value, i) !== 'mistake')
}
const mGrade = computed(() => (mq.value && mPick.value !== null ? gradeMix(mq.value, mPick.value) : null))

// ---- flop trainer
const fq = ref<FlopSpot | null>(null)
const fPick = ref<FlopAnswer | null>(null)
const FLOP_OPTIONS: { key: FlopAnswer; label: string }[] = [
  { key: 'small', label: 'Bet small (≈1/3 pot), most hands' },
  { key: 'big', label: 'Bet big (≈2/3 pot), polarised' },
  { key: 'check', label: 'Check most of the range' },
]
function nextFlop() {
  fq.value = makeFlopSpot(Math.random)
  fPick.value = null
}
function pickFlop(k: FlopAnswer) {
  if (fPick.value || !fq.value) return
  fPick.value = k
  record('train-flop', k === fq.value.answer || k === fq.value.closeCall)
}
const fGrade = computed(() => (fq.value && fPick.value ? (fPick.value === fq.value.answer ? 'best' : fPick.value === fq.value.closeCall ? 'mix' : 'mistake') : null))

// ---- equity guess
const eq = ref<EquityGuess | null>(null)
const ePick = ref<number | null>(null)
function nextEq() {
  eq.value = makeEquityGuess(Math.random, HAND_EQUITY)
  ePick.value = null
}
function pickEq(i: number) {
  if (ePick.value !== null || !eq.value) return
  ePick.value = i
  record('train-eq', i === eq.value.answer)
}

function start(m: 'mix' | 'flop' | 'eq') {
  mode.value = m
  if (m === 'mix' && !mq.value) nextMix()
  if (m === 'flop' && !fq.value) nextFlop()
  if (m === 'eq' && !eq.value) nextEq()
}
const gradeText = { best: 'Correct: the main action.', mix: 'Acceptable: this is part of a mixed strategy.', mistake: 'Not in the strategy.' }
</script>

<template>
  <div class="train">
    <div class="modes">
      <button :class="{ on: mode === 'plan' }" @click="mode = 'plan'">Daily plan</button>
      <button :class="{ on: mode === 'mix' }" @click="start('mix')">Preflop frequencies</button>
      <button :class="{ on: mode === 'flop' }" @click="start('flop')">Flop trainer</button>
      <button :class="{ on: mode === 'eq' }" @click="start('eq')">Equity sense</button>
    </div>

    <section v-if="mode === 'plan'" class="card-panel">
      <h3>Your training session, the way a coach would set it</h3>
      <p class="muted small">Modern study is short, focused and repeated: warm up, play with one goal, review your mistakes, learn one idea, write it down.</p>
      <label class="small">Time today
        <select v-model.number="minutes"><option :value="30">30 minutes</option><option :value="60">60 minutes</option><option :value="90">90 minutes</option></select>
      </label>
      <p class="small">{{ planDone }} of {{ plan.length }} blocks done today.</p>
      <article v-for="b in plan" :key="b.id" class="block" :class="{ ok: doneToday.has(b.id) }">
        <button class="tick" :aria-pressed="doneToday.has(b.id)" :aria-label="doneToday.has(b.id) ? 'Mark not done' : 'Mark done'" @click="toggleBlock(b.id)">{{ doneToday.has(b.id) ? '✓' : '' }}</button>
        <div class="txt">
          <div class="ttl"><b>{{ b.title }}</b> <span class="muted small">{{ b.minutes }} min</span></div>
          <div class="small">{{ b.what }}</div>
          <div class="muted small">Why: {{ b.why }}</div>
          <button v-if="b.go" class="link" @click="b.go === 'train' ? start('flop') : emit('go', b.go as GoTab)">Open</button>
        </div>
      </article>
    </section>

    <section v-else-if="mode === 'mix'" class="card-panel">
      <h3>Preflop frequencies</h3>
      <p class="muted small">Solvers do not say "always raise"; many hands are mixed, such as raise 60% and call 40%. Pick the action you would take; "acceptable" means it is part of the mix. Your record: {{ acc('train-mix') }}.</p>
      <template v-if="mq">
        <p class="cat muted small">{{ mq.spotLabel }}</p>
        <p class="prompt">{{ mq.scenario }} You hold <b>{{ mq.cls }}</b>. What do you do?</p>
        <div class="opts">
          <button v-for="(o, i) in mq.options" :key="i" :disabled="mPick !== null" :class="{ right: mPick !== null && mq.freq[i]! >= 0.5, mixc: mPick !== null && mq.freq[i]! >= 0.15 && mq.freq[i]! < 0.5, wrong: mPick === i && mGrade === 'mistake' }" @click="pickMix(i)">{{ o }}</button>
        </div>
        <div v-if="mGrade" class="fb"><b>{{ gradeText[mGrade] }}</b> {{ mixExplain(mq) }}<div><button class="primary" @click="nextMix">Next hand</button></div></div>
      </template>
    </section>

    <section v-else-if="mode === 'flop'" class="card-panel">
      <h3>Flop trainer: single-raised pot, you are the button</h3>
      <p class="muted small">You raised the button, the big blind called, 100bb deep. Read the board, decide how to c-bet. Your record: {{ acc('train-flop') }}.</p>
      <template v-if="fq">
        <div class="board"><PlayingCard v-for="c in fq.board" :key="c" :card="c" /></div>
        <div class="opts col">
          <button v-for="o in FLOP_OPTIONS" :key="o.key" :disabled="!!fPick" :class="{ right: fPick && o.key === fq.answer, mixc: fPick && o.key === fq.closeCall, wrong: fPick === o.key && fGrade === 'mistake' }" @click="pickFlop(o.key)">{{ o.label }}</button>
        </div>
        <div v-if="fGrade" class="fb"><b>{{ fGrade === 'best' ? 'Correct.' : fGrade === 'mix' ? 'Also fine: close spot.' : 'Not the main line.' }}</b> {{ fq.explain }}<div><button class="primary" @click="nextFlop">Next flop</button></div></div>
      </template>
    </section>

    <section v-else class="card-panel">
      <h3>Equity sense</h3>
      <p class="muted small">Good players know how strong a hand is without a calculator. Estimate, then compare. Your record: {{ acc('train-eq') }}.</p>
      <template v-if="eq">
        <p class="prompt">How much equity does <b>{{ eq.cls }}</b> have against {{ eq.villain }}?</p>
        <div class="opts">
          <button v-for="(o, i) in eq.options" :key="i" :disabled="ePick !== null" :class="{ right: ePick !== null && i === eq.answer, wrong: ePick === i && i !== eq.answer }" @click="pickEq(i)">{{ o }}%</button>
        </div>
        <div v-if="ePick !== null" class="fb"><b>{{ ePick === eq.answer ? 'Correct.' : 'Not quite.' }}</b> {{ eq.explain }}<div><button class="primary" @click="nextEq">Next hand</button></div></div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.train { display: flex; flex-direction: column; gap: 14px; max-width: 900px; }
.block { display: flex; gap: 10px; padding: 8px 0; border-top: 1px solid var(--border); }
.block.ok { opacity: 0.65; }
.tick { flex: 0 0 24px; width: 24px; height: 24px; padding: 0; border-radius: 6px; }
.block.ok .tick { background: var(--accent); color: #0b1620; }
.link { background: none; border: 0; padding: 0; color: var(--accent); text-decoration: underline; cursor: pointer; font-size: 12.5px; }
.prompt { font-size: 16px; line-height: 1.45; margin: 8px 0 12px; }
.board { display: flex; gap: 8px; margin: 10px 0; --card-w: 56px; --card-h: 80px; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
.opts.col { grid-template-columns: 1fr; max-width: 420px; }
.opts button { padding: 11px; font-size: 14.5px; }
.opts .right { background: #1f7a45; color: #fff; }
.opts .mixc { background: #8a6d1f; color: #fff; }
.opts .wrong { background: #8a2f2f; color: #fff; }
.fb { margin-top: 12px; font-size: 13.5px; line-height: 1.5; }
.fb .primary { margin-top: 8px; }
</style>
