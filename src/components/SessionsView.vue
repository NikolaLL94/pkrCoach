<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { pendingTopic } from '../composables/useNav'
import { cheatSheet, quizScore, sessionTopics, topicById, topicMinutes } from '../engine/sessions'
import type { SessionStep } from '../engine/sessions'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const g = useGame()
const s = g.settings
const topics = sessionTopics()

const topicId = ref<string | null>(null)
const idx = ref(0)
const finished = ref(false)
const elapsed = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

const topic = computed(() => (topicId.value ? topicById(topicId.value) : undefined))
const step = computed<SessionStep | undefined>(() => topic.value?.steps[idx.value])
const doneIds = (id: string): string[] => s.sessions.done[id] ?? []
const pct = (id: string) => {
  const t = topicById(id)!
  return Math.round((doneIds(id).length / t.steps.length) * 100)
}
const clock = computed(() => `${Math.floor(elapsed.value / 60)}:${String(elapsed.value % 60).padStart(2, '0')}`)
const planned = computed(() => (topic.value ? topicMinutes(topic.value) : 0))
const sheet = computed(() => (topic.value ? cheatSheet(topic.value) : []))
const score = computed(() => (topic.value ? quizScore(topic.value, s.sessions.quiz) : { right: 0, total: 0 }))

function start(id: string, fromStart = false) {
  const t = topicById(id)!
  topicId.value = id
  finished.value = false
  const firstOpen = t.steps.findIndex((x) => !doneIds(id).includes(x.id))
  idx.value = fromStart || firstOpen < 0 ? 0 : firstOpen
  elapsed.value = 0
  clearInterval(timer)
  timer = setInterval(() => elapsed.value++, 1000)
  window.scrollTo?.({ top: 0 })
}
function leave() {
  clearInterval(timer)
  topicId.value = null
}
onBeforeUnmount(() => clearInterval(timer))
if (pendingTopic.value && topicById(pendingTopic.value)) {
  const id = pendingTopic.value
  pendingTopic.value = null
  start(id)
}

function complete() {
  if (!topic.value || !step.value) return
  const id = topic.value.id
  if (!doneIds(id).includes(step.value.id)) s.sessions.done = { ...s.sessions.done, [id]: [...doneIds(id), step.value.id] }
}
function next() {
  complete()
  if (!topic.value) return
  if (idx.value < topic.value.steps.length - 1) idx.value++
  else {
    finished.value = true
    clearInterval(timer)
  }
  window.scrollTo?.({ top: 0 })
}
function back() {
  if (idx.value > 0) idx.value--
}
function reset(id: string) {
  const d = { ...s.sessions.done }
  delete d[id]
  s.sessions.done = d
  const q = { ...s.sessions.quiz }
  for (const k of Object.keys(q)) if (k.startsWith(id + ':') || topicById(id)!.steps.some((x) => k.startsWith(x.id + ':'))) delete q[k]
  s.sessions.quiz = q
}

const key = (i: number) => `${step.value!.id}:${i}`
function answer(i: number, o: number) {
  if (s.sessions.quiz[key(i)] !== undefined) return
  s.sessions.quiz = { ...s.sessions.quiz, [key(i)]: o }
}
const answered = (i: number) => s.sessions.quiz[key(i)]
const allAnswered = computed(() => !step.value?.quiz || step.value.quiz.every((_, i) => answered(i) !== undefined))
const kindLabel = { learn: 'Learn', calc: 'Work it out', quiz: 'Quiz', practice: 'Practice' } as const
</script>

<template>
  <div class="sessions">
    <!-- topic picker -->
    <template v-if="!topic">
      <p class="muted intro">Pick one topic and work through it in about an hour: short explanations, numbers you can calculate yourself, a quiz, then practice at the table. Your place is saved.</p>
      <div class="topics">
        <article v-for="t in topics" :key="t.id" class="card-panel topic">
          <div class="tags">
            <span class="tag">{{ t.level }}</span>
            <span class="tag">{{ t.format === 'both' ? 'Cash + tournament' : t.format === 'cash' ? 'Cash' : 'Tournament' }}</span>
            <span class="tag">~{{ topicMinutes(t) }} min</span>
          </div>
          <h3>{{ t.title }}</h3>
          <p class="muted small">{{ t.blurb }}</p>
          <ol class="outline small muted"><li v-for="x in t.steps" :key="x.id" :class="{ done: doneIds(t.id).includes(x.id) }">{{ x.title }}</li></ol>
          <div class="progress" role="progressbar" :aria-valuenow="pct(t.id)"><i :style="{ width: pct(t.id) + '%' }" /></div>
          <div class="row">
            <button class="primary" @click="start(t.id)">{{ pct(t.id) === 0 ? 'Start session' : pct(t.id) === 100 ? 'Review' : 'Continue' }}</button>
            <button v-if="pct(t.id) > 0" class="link" @click="reset(t.id)">Reset</button>
          </div>
        </article>
      </div>
    </template>

    <!-- finished -->
    <section v-else-if="finished" class="card-panel done-screen">
      <h2>Session complete: {{ topic.title }}</h2>
      <p class="muted">Time: {{ clock }} of about {{ planned }} min<span v-if="score.total"> · Quiz: {{ score.right }}/{{ score.total }}</span></p>
      <h3>Your cheat sheet</h3>
      <ul class="sheet"><li v-for="(t, i) in sheet" :key="i">{{ t }}</li></ul>
      <p class="small muted">Tip: write the three rules you want to remember on paper, then play with them tomorrow.</p>
      <div class="row">
        <button class="primary" @click="emit('go', 'table')">Play hands</button>
        <button @click="start(topic.id, true)">Run again</button>
        <button @click="leave">All topics</button>
      </div>
    </section>

    <!-- runner -->
    <div v-else-if="step" class="runner">
      <aside class="card-panel rail">
        <button class="link" @click="leave">← All topics</button>
        <h3>{{ topic.title }}</h3>
        <p class="small muted">{{ clock }} / ~{{ planned }} min</p>
        <ol>
          <li v-for="(x, i) in topic.steps" :key="x.id">
            <button :class="{ cur: i === idx, ok: doneIds(topic.id).includes(x.id) }" @click="idx = i">
              <span class="dot">{{ doneIds(topic.id).includes(x.id) ? '✓' : i + 1 }}</span>
              <span>{{ x.title }} <em>{{ x.minutes }}m</em></span>
            </button>
          </li>
        </ol>
      </aside>

      <article class="card-panel stepcard">
        <div class="progress"><i :style="{ width: ((idx + 1) / topic.steps.length) * 100 + '%' }" /></div>
        <div class="tags"><span class="tag">{{ kindLabel[step.kind] }}</span><span class="tag">Step {{ idx + 1 }} of {{ topic.steps.length }}</span><span class="tag">~{{ step.minutes }} min</span></div>
        <h2>{{ step.title }}</h2>
        <p v-for="(t, i) in step.text" :key="i" class="body">{{ t }}</p>

        <div v-if="step.formula" class="formula"><span class="small muted">Formula</span><code>{{ step.formula }}</code></div>

        <div v-if="step.table" class="tablewrap">
          <table>
            <thead><tr><th v-for="h in step.table.head" :key="h">{{ h }}</th></tr></thead>
            <tbody><tr v-for="(r, i) in step.table.rows" :key="i"><td v-for="(c, j) in r" :key="j">{{ c }}</td></tr></tbody>
          </table>
        </div>

        <ul v-if="step.points" class="points"><li v-for="(p, i) in step.points" :key="i">{{ p }}</li></ul>

        <div v-if="step.example" class="example">
          <b>{{ step.example.title }}</b>
          <ol><li v-for="(l, i) in step.example.lines" :key="i">{{ l }}</li></ol>
        </div>

        <div v-if="step.quiz" class="quiz">
          <div v-for="(q, qi) in step.quiz" :key="qi" class="q">
            <p><b>{{ qi + 1 }}. {{ q.q }}</b></p>
            <div class="opts">
              <button v-for="(o, oi) in q.options" :key="oi" :disabled="answered(qi) !== undefined" :class="{ right: answered(qi) !== undefined && oi === q.answer, wrong: answered(qi) === oi && oi !== q.answer }" @click="answer(qi, oi)">{{ o }}</button>
            </div>
            <p v-if="answered(qi) !== undefined" class="fb small"><b>{{ answered(qi) === q.answer ? 'Correct.' : 'Not quite.' }}</b> {{ q.why }}</p>
          </div>
        </div>

        <div v-if="step.takeaway" class="take"><span class="small muted">Remember</span><p>{{ step.takeaway }}</p></div>
        <button v-if="step.go" class="gobtn" @click="emit('go', step.go.tab)">{{ step.go.label }} →</button>

        <div class="nav">
          <button :disabled="idx === 0" @click="back">Back</button>
          <button class="primary" :disabled="!allAnswered" @click="next">{{ idx === topic.steps.length - 1 ? 'Finish session' : 'Done, next step' }}</button>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.sessions { display: flex; flex-direction: column; gap: 14px; }
.intro { margin: 0; max-width: 70ch; }
.topics { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.topic { display: flex; flex-direction: column; gap: 10px; }
.topic h3 { font-size: 18px; }
.tags { display: flex; gap: 6px; flex-wrap: wrap; }
.tag { font-size: 11.5px; padding: 2px 9px; border-radius: 999px; background: var(--panel-2); color: var(--muted); border: 1px solid var(--border); }
.outline { margin: 0; padding-left: 18px; display: grid; gap: 1px; }
.outline .done { color: var(--good); }
.row { display: flex; gap: 10px; align-items: center; margin-top: auto; flex-wrap: wrap; }
.link { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font-size: 13px; }
.link:hover:not(:disabled) { background: none; text-decoration: underline; }
.runner { display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: 16px; align-items: start; }
.rail { position: sticky; top: 14px; display: flex; flex-direction: column; gap: 8px; }
.rail ol { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; }
.rail li button { display: flex; gap: 10px; width: 100%; text-align: left; border: 0; background: transparent; padding: 7px 6px; border-radius: 8px; font-size: 13.5px; color: var(--text-2); }
.rail li button.cur { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.rail em { font-style: normal; color: var(--muted); font-size: 11.5px; }
.dot { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; border: 1px solid var(--border-2); font-size: 11px; }
.rail li button.ok .dot { background: var(--good); border-color: var(--good); color: #052e1b; }
.stepcard { display: flex; flex-direction: column; gap: 14px; max-width: 820px; }
.stepcard h2 { font-size: 24px; }
.body { margin: 0; font-size: 16px; line-height: 1.65; max-width: 68ch; }
.formula { background: var(--panel-2); border-left: 3px solid var(--accent); border-radius: 8px; padding: 10px 14px; display: grid; gap: 2px; }
.formula code { display: block; font-size: 14.5px; font-weight: 600; white-space: pre-line; line-height: 1.6; }
.tablewrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font-size: 14px; }
th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid var(--border); }
th { font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.points { margin: 0; padding-left: 20px; display: grid; gap: 8px; line-height: 1.55; max-width: 68ch; }
.example { background: var(--panel-2); border-radius: 10px; padding: 12px 16px; }
.example ol { margin: 8px 0 0; padding-left: 20px; display: grid; gap: 5px; line-height: 1.5; }
.q { padding: 10px 0; border-top: 1px solid var(--border); }
.q p { margin: 0 0 8px; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.opts .right { background: #1f7a45; color: #fff; border-color: #1f7a45; }
.opts .wrong { background: #8a2f2f; color: #fff; border-color: #8a2f2f; }
.fb { margin-top: 8px !important; }
.take { background: var(--accent-soft); border-radius: 10px; padding: 10px 16px; }
.take p { margin: 2px 0 0; font-weight: 600; }
.gobtn { align-self: flex-start; }
.nav { display: flex; justify-content: space-between; gap: 10px; margin-top: 6px; }
.done-screen { max-width: 760px; display: flex; flex-direction: column; gap: 12px; }
.sheet { margin: 0; padding-left: 20px; display: grid; gap: 8px; line-height: 1.5; }
@media (max-width: 860px) {
  .runner { grid-template-columns: 1fr; }
  .rail { position: static; }
  .rail ol { display: none; }
  .stepcard h2 { font-size: 21px; }
}
</style>
