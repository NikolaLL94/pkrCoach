<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { pendingTopic } from '../composables/useNav'
import { PLAN, WEEKS, currentDay, dayTaskMinutes } from '../engine/plan30'
import type { PlanDay, PlanTask } from '../engine/plan30'
import { pickScenarios } from '../engine/scenarios'
import type { Scenario } from '../engine/scenarios'
import ScenarioRunner from './ScenarioRunner.vue'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const g = useGame()
const s = g.settings
const today = () => new Date().toISOString().slice(0, 10)

const started = computed(() => !!s.plan30.start)
const cur = computed(() => currentDay(s.plan30.start))
const selected = ref<number>(1)
const day = computed<PlanDay>(() => PLAN[selected.value - 1]!)
const items = ref<Scenario[] | null>(null)

const doneSet = (d: number) => new Set(s.plan30.done[String(d)] ?? [])
const dayDone = (d: PlanDay) => {
  const set = doneSet(d.day)
  return d.tasks.every((t) => set.has(t.id)) && set.has('check')
}
const completed = computed(() => PLAN.filter(dayDone).length)
const passedChecks = computed(() => Object.keys(s.plan30.checks).length)

function begin() {
  s.plan30 = { ...s.plan30, start: today() }
  selected.value = 1
}
function resetPlan() {
  if (window.confirm('Reset the 30-day plan and its progress?')) s.plan30 = { start: null, done: {}, checks: {} }
}
function mark(d: number, id: string, on: boolean) {
  const set = doneSet(d)
  if (on) set.add(id)
  else set.delete(id)
  s.plan30 = { ...s.plan30, done: { ...s.plan30.done, [String(d)]: [...set] } }
}
function open(t: PlanTask) {
  if (t.kind === 'session' && t.topic) pendingTopic.value = t.topic
  emit('go', t.kind === 'session' ? 'sessions' : (t.tab ?? 'table'))
}
function startCheck() {
  const c = day.value.check
  items.value = pickScenarios(c.tags, c.n, s.scenarios, Math.random, !!c.weak)
}
function finished(r: { pct: number }) {
  s.plan30 = { ...s.plan30, checks: { ...s.plan30.checks, [String(selected.value)]: Math.max(r.pct, s.plan30.checks[String(selected.value)] ?? 0) } }
  if (r.pct >= day.value.check.pass) mark(selected.value, 'check', true)
}
function pick(d: number) {
  selected.value = d
  items.value = null
}
const status = (d: PlanDay) => (dayDone(d) ? 'done' : d.day === cur.value ? 'today' : d.day < cur.value ? 'late' : '')
</script>

<template>
  <div class="plan">
    <section v-if="!started" class="card-panel hero">
      <h2>30 days to a stronger game</h2>
      <p class="muted">About an hour a day. Each day has a few focused tasks and a short checkpoint of edge-case scenarios that you must pass (70%, final exam 80%). Four weeks: maths and preflop, postflop, bluffs and reads, then tournaments and a full review.</p>
      <ul class="weeks"><li v-for="w in WEEKS" :key="w.n"><b>Week {{ w.n }}: {{ w.title }}</b> <span class="muted">{{ w.blurb }}</span></li></ul>
      <button class="primary" @click="begin">Start today (day 1)</button>
    </section>

    <template v-else>
      <section class="card-panel summary">
        <div class="kpi"><b>Day {{ cur }}</b><span>of 30</span></div>
        <div class="kpi"><b>{{ completed }}</b><span>days complete</span></div>
        <div class="kpi"><b>{{ passedChecks }}</b><span>checkpoints passed</span></div>
        <div class="bar"><div class="progress"><i :style="{ width: (completed / 30) * 100 + '%' }" /></div><button class="link" @click="resetPlan">Reset plan</button></div>
      </section>

      <div v-for="w in WEEKS" :key="w.n" class="week">
        <div class="wt"><b>Week {{ w.n }}: {{ w.title }}</b></div>
        <div class="tiles">
          <button v-for="d in PLAN.filter((x) => x.week === w.n)" :key="d.day" class="tile" :class="[status(d), { sel: selected === d.day }]" :aria-label="`Day ${d.day}: ${d.title}`" @click="pick(d.day)">
            <span class="n">{{ d.day }}</span><span class="t">{{ d.title }}</span><i v-if="dayDone(d)">✓</i>
          </button>
        </div>
      </div>

      <section class="card-panel detail">
        <div class="tags"><span class="tag">Day {{ day.day }}</span><span class="tag">Week {{ day.week }}</span><span class="tag">~{{ dayTaskMinutes(day) }} min</span></div>
        <h2>{{ day.title }}</h2>
        <p class="muted">{{ day.goal }}</p>

        <ScenarioRunner v-if="items" :items="items" :title="day.check.label" :pass="day.check.pass" @finish="finished" @exit="items = null" />
        <template v-else>
          <ul class="tasks">
            <li v-for="t in day.tasks" :key="t.id" :class="{ ok: doneSet(day.day).has(t.id) }">
              <label><input type="checkbox" :checked="doneSet(day.day).has(t.id)" @change="mark(day.day, t.id, ($event.target as HTMLInputElement).checked)" /> <span>{{ t.label }} <em class="muted small">{{ t.minutes }} min</em></span></label>
              <button class="small-btn" @click="open(t)">Open</button>
            </li>
            <li :class="{ ok: doneSet(day.day).has('check') }" class="check">
              <label><input type="checkbox" disabled :checked="doneSet(day.day).has('check')" /> <span><b>{{ day.check.label }}</b>: {{ day.check.n }} scenarios, pass at {{ day.check.pass }}% <em v-if="s.plan30.checks[String(day.day)] !== undefined" class="muted small">best {{ s.plan30.checks[String(day.day)] }}%</em></span></label>
              <button class="primary small-btn" @click="startCheck">{{ s.plan30.checks[String(day.day)] === undefined ? 'Start' : 'Retake' }}</button>
            </li>
          </ul>
          <p v-if="dayDone(day)" class="pos"><b>Day complete.</b> Move on tomorrow, or open the next tile.</p>
        </template>
      </section>
    </template>
  </div>
</template>

<style scoped>
.plan { display: flex; flex-direction: column; gap: 14px; }
.hero { max-width: 760px; display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
.weeks { margin: 0; padding-left: 18px; display: grid; gap: 6px; }
.summary { display: grid; grid-template-columns: repeat(3, auto) 1fr; gap: 28px; align-items: center; }
.bar { display: flex; align-items: center; gap: 12px; }
.bar .progress { flex: 1; }
.link { background: none; border: 0; padding: 0; color: var(--muted); font-size: 12.5px; cursor: pointer; }
.week { display: grid; gap: 6px; }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.tile { position: relative; display: flex; gap: 8px; align-items: center; text-align: left; padding: 9px 10px; border-radius: 10px; }
.tile .n { flex: none; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: var(--panel-2); font-size: 12px; font-weight: 600; }
.tile .t { font-size: 12.5px; line-height: 1.25; }
.tile i { position: absolute; top: 4px; right: 8px; font-style: normal; color: var(--good); font-weight: 700; }
.tile.today { border-color: var(--accent); }
.tile.done { background: rgba(31, 157, 90, 0.12); }
.tile.late:not(.done) { border-style: dashed; }
.tile.sel { outline: 2px solid var(--accent); outline-offset: 1px; }
.detail { display: flex; flex-direction: column; gap: 10px; }
.tags { display: flex; gap: 6px; }
.tag { font-size: 11.5px; padding: 2px 9px; border-radius: 999px; background: var(--panel-2); color: var(--muted); border: 1px solid var(--border); }
.tasks { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.tasks li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
.tasks label { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; }
.tasks input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--accent); }
.tasks li.ok span { opacity: 0.6; text-decoration: line-through; }
.small-btn { padding: 5px 12px; font-size: 13px; flex: none; }
.pos { color: var(--good); }
@media (max-width: 860px) { .summary { grid-template-columns: repeat(3, 1fr); } .bar { grid-column: 1 / -1; } }
</style>
