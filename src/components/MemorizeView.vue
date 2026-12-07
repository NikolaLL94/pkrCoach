<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { useProgress } from '../composables/useProgress'
import { CATEGORIES, grade, nextQuestion } from '../engine/drill'
import type { FormatFilter, Question } from '../engine/drill'
import { memoSections } from '../engine/memorize'

const g = useGame()
const s = g.settings
const mode = ref<'learn' | 'quiz'>('learn')
const format = ref<FormatFilter>('all')
const allSections = memoSections()
const sections = computed(() => allSections.filter((x) => format.value === 'all' || x.format === 'both' || x.format === format.value))
const total = computed(() => sections.value.reduce((n, x) => n + x.items.length, 0))
const mastered = computed(() => new Set(s.mastered))
const done = computed(() => sections.value.reduce((n, x) => n + x.items.filter((i) => mastered.value.has(i.id)).length, 0))
const hideMastered = ref(false)
const reveal = ref<Set<string>>(new Set())

function toggle(id: string) {
  s.mastered = mastered.value.has(id) ? s.mastered.filter((x) => x !== id) : [...s.mastered, id]
}
function flip(id: string) {
  const r = new Set(reveal.value)
  if (r.has(id)) r.delete(id)
  else r.add(id)
  reveal.value = r
}
const visible = <T extends { id: string }>(items: T[]): T[] => items.filter((i) => !(hideMastered.value && mastered.value.has(i.id)))

// ---- quiz
const q = ref<Question | null>(null)
const picked = ref<number | null>(null)
const streak = ref(0)
const asked = ref(0)
const correct = ref(0)
let last: string | undefined
function next() {
  q.value = nextQuestion(Math.random, s.drill, last, format.value)
  last = q.value.cat
  picked.value = null
}
function choose(i: number) {
  if (picked.value !== null || !q.value) return
  picked.value = i
  const ok = i === q.value.answer
  s.drill = grade(s.drill, q.value.cat, ok)
  useProgress().award('drill', ok)
  asked.value++
  if (ok) {
    correct.value++
    streak.value++
  } else streak.value = 0
}
function startQuiz() {
  mode.value = 'quiz'
  if (!q.value) next()
}
const stats = computed(() =>
  CATEGORIES.filter((c) => format.value === 'all' || c.format === 'both' || c.format === format.value).map((c) => {
    const d = s.drill[c.id]
    return { id: c.id, label: c.label, seen: d?.seen ?? 0, pct: d && d.seen ? Math.round((d.right / d.seen) * 100) : null, box: d?.box ?? 0 }
  }),
)
const weakest = computed(() => [...stats.value].filter((x) => x.seen >= 3 && x.pct !== null).sort((a, b) => a.pct! - b.pct!)[0] ?? null)
</script>

<template>
  <div class="mem">
    <div class="modes">
      <select v-model="format" aria-label="Format" @change="mode === 'quiz' && next()">
        <option value="all">Cash + tournament</option>
        <option value="cash">Cash games</option>
        <option value="tour">Tournaments</option>
      </select>
      <button :class="{ on: mode === 'learn' }" @click="mode = 'learn'">Learn ({{ done }}/{{ total }} mastered)</button>
      <button :class="{ on: mode === 'quiz' }" @click="startQuiz">Quiz me</button>
    </div>

    <template v-if="mode === 'learn'">
      <div class="card-panel intro">
        <div class="bar"><div class="fill" :style="{ width: (done / Math.max(1, total)) * 100 + '%' }" /></div>
        <p class="muted small">
          Read the number, cover the explanation and say it out loud, then tick it when you can give it without looking. Then switch to <b>Quiz me</b> to test it.
        </p>
        <label class="check"><input v-model="hideMastered" type="checkbox" /> Hide mastered items</label>
      </div>
      <section v-for="sec in sections" :key="sec.id" class="card-panel">
        <h3>{{ sec.title }}</h3>
        <p class="muted small">{{ sec.blurb }}</p>
        <article v-for="it in visible(sec.items)" :key="it.id" class="item" :class="{ ok: mastered.has(it.id) }">
          <button class="tick" :aria-pressed="mastered.has(it.id)" :aria-label="mastered.has(it.id) ? 'Unmark mastered' : 'Mark mastered'" @click="toggle(it.id)">{{ mastered.has(it.id) ? '✓' : '' }}</button>
          <div class="txt">
            <div class="ttl">{{ it.title }}</div>
            <div class="val">{{ it.value }}</div>
            <div class="hook">Remember: {{ it.hook }}</div>
            <button class="link" @click="flip(it.id)">{{ reveal.has(it.id) ? 'Hide' : 'Show' }} how it is calculated</button>
            <div v-if="reveal.has(it.id)" class="derive">{{ it.derive }}</div>
          </div>
        </article>
        <p v-if="!visible(sec.items).length" class="muted small">All mastered here.</p>
      </section>
    </template>

    <template v-else>
      <div class="card-panel quiz">
        <div class="score muted small">Session: {{ correct }}/{{ asked }} correct · streak {{ streak }}</div>
        <template v-if="q">
          <div class="cat muted small">{{ q.catLabel }}</div>
          <p class="prompt">{{ q.prompt }}</p>
          <div class="opts">
            <button
              v-for="(o, i) in q.options"
              :key="i"
              :class="{ right: picked !== null && i === q.answer, wrong: picked === i && i !== q.answer }"
              :disabled="picked !== null"
              @click="choose(i)"
            >
              {{ o }}
            </button>
          </div>
          <div v-if="picked !== null" class="fb">
            <b>{{ picked === q.answer ? 'Correct.' : 'Not quite.' }}</b> {{ q.explain }}
            <div><button class="primary" @click="next">Next question</button></div>
          </div>
        </template>
      </div>
      <div class="card-panel">
        <h3>Your drill record</h3>
        <p v-if="weakest" class="small">Weakest area: <b>{{ weakest.label }}</b> ({{ weakest.pct }}% correct). It comes up more often until it is solid.</p>
        <table class="tbl">
          <tbody>
            <tr v-for="r in stats" :key="r.id">
              <td>{{ r.label }}</td>
              <td class="n">{{ r.pct === null ? '-' : r.pct + '%' }}</td>
              <td class="muted small">{{ r.seen }} asked</td>
              <td class="muted small">level {{ r.box }}/4</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
.mem { display: flex; flex-direction: column; gap: 14px; max-width: 900px; }
.bar { height: 6px; border-radius: 3px; background: var(--border); overflow: hidden; margin-bottom: 8px; }
.fill { height: 100%; background: var(--accent); }
.item { display: flex; gap: 10px; padding: 8px 0; border-top: 1px solid var(--border); }
.item.ok { opacity: 0.65; }
.tick { flex: 0 0 24px; width: 24px; height: 24px; padding: 0; border-radius: 6px; }
.item.ok .tick { background: var(--accent); color: #0b1620; }
.ttl { font-weight: 600; font-size: 14px; }
.val { font-size: 14px; margin: 2px 0; font-family: ui-monospace, monospace; word-break: break-word; }
.hook { font-size: 12.5px; color: var(--accent); }
.link { background: none; border: 0; padding: 0; color: var(--muted); font-size: 12px; text-decoration: underline; cursor: pointer; }
.derive { margin-top: 4px; font-size: 12.5px; color: var(--text-2); line-height: 1.45; }
.quiz .prompt { font-size: 17px; margin: 6px 0 12px; line-height: 1.4; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
.opts button { padding: 12px; font-size: 15px; }
.opts .right { background: #1f7a45; color: #fff; }
.opts .wrong { background: #8a2f2f; color: #fff; }
.fb { margin-top: 12px; font-size: 14px; line-height: 1.5; }
.fb .primary { margin-top: 8px; }
</style>
