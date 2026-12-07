<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGame } from '../composables/useGame'
import { useProgress } from '../composables/useProgress'
import { TAG_LABEL, gradeScenario, isMulti } from '../engine/scenarios'
import type { Scenario } from '../engine/scenarios'

const props = defineProps<{ items: Scenario[]; title: string; pass?: number }>()
const emit = defineEmits<{ (e: 'finish', r: { right: number; total: number; pct: number }): void; (e: 'exit'): void }>()
const g = useGame()
const s = g.settings

const idx = ref(0)
const picked = ref<number[]>([])
const submitted = ref(false)
const right = ref(0)
const done = ref(false)
const order = ref<number[]>([])

const sc = computed(() => props.items[idx.value]!)
const multi = computed(() => isMulti(sc.value))
function load() {
  const idxs = sc.value.options.map((_, i) => i)
  order.value = idxs.sort(() => Math.random() - 0.5)
  picked.value = []
  submitted.value = false
}
watch(() => props.items, () => { idx.value = 0; right.value = 0; done.value = false; load() }, { immediate: true })

function toggle(i: number) {
  if (submitted.value) return
  if (multi.value) picked.value = picked.value.includes(i) ? picked.value.filter((x) => x !== i) : [...picked.value, i]
  else picked.value = [i]
}
const ok = computed(() => submitted.value && gradeScenario(sc.value, picked.value))
function submit() {
  if (!picked.value.length || submitted.value) return
  submitted.value = true
  const good = gradeScenario(sc.value, picked.value)
  if (good) right.value++
  useProgress().award('scenario', good)
  const old = s.scenarios[sc.value.id] ?? { seen: 0, right: 0, last: false }
  s.scenarios = { ...s.scenarios, [sc.value.id]: { seen: old.seen + 1, right: old.right + (good ? 1 : 0), last: good } }
}
function next() {
  if (idx.value < props.items.length - 1) {
    idx.value++
    load()
  } else {
    done.value = true
    emit('finish', { right: right.value, total: props.items.length, pct: Math.round((right.value / props.items.length) * 100) })
  }
}
const pct = computed(() => Math.round((right.value / Math.max(1, props.items.length)) * 100))
const passed = computed(() => pct.value >= (props.pass ?? 70))
const kindLabel = { edge: 'Edge case', calc: 'Calculate', concept: 'Concept' } as const
</script>

<template>
  <div class="runner">
    <section v-if="done" class="card-panel result">
      <h3>{{ title }}: {{ right }} / {{ items.length }} ({{ pct }}%)</h3>
      <p :class="passed ? 'pos' : 'neg'"><b>{{ passed ? 'Passed.' : 'Not yet.' }}</b> {{ pass ? `You need ${pass}% to pass.` : '' }} Anything you missed will come back first next time.</p>
      <div class="row"><button class="primary" @click="emit('exit')">Done</button></div>
    </section>

    <section v-else class="card-panel">
      <div class="progress"><i :style="{ width: (idx / items.length) * 100 + '%' }" /></div>
      <div class="tags"><span class="tag">{{ title }}</span><span class="tag">{{ idx + 1 }} / {{ items.length }}</span><span class="tag">{{ kindLabel[sc.kind] }}</span><span class="tag">{{ TAG_LABEL[sc.tag] }}</span></div>
      <h3>{{ sc.title }}</h3>
      <p v-for="(l, i) in sc.setup" :key="i" class="setup">{{ l }}</p>
      <p class="q"><b>{{ sc.question }}</b></p>
      <p class="small muted">{{ multi ? 'Select all that apply.' : 'Choose one.' }}</p>
      <div class="opts" role="group">
        <label v-for="i in order" :key="i" class="opt" :class="{ sel: picked.includes(i), good: submitted && sc.options[i]!.ok, bad: submitted && picked.includes(i) && !sc.options[i]!.ok }">
          <input :type="multi ? 'checkbox' : 'radio'" name="opt" :checked="picked.includes(i)" :disabled="submitted" @change="toggle(i)" />
          <span>{{ sc.options[i]!.t }}</span>
          <b v-if="submitted && sc.options[i]!.ok" class="mark">✓</b>
          <b v-else-if="submitted && picked.includes(i)" class="mark">✗</b>
        </label>
      </div>
      <div v-if="submitted" class="fb">
        <p><b :class="ok ? 'pos' : 'neg'">{{ ok ? 'Correct.' : 'Not quite.' }}</b> {{ sc.why }}</p>
        <div class="how"><b class="small">Work it out yourself</b><ol><li v-for="(h, i) in sc.how" :key="i">{{ h }}</li></ol></div>
      </div>
      <div class="row">
        <button v-if="!submitted" class="primary" :disabled="!picked.length" @click="submit">Check answer</button>
        <button v-else class="primary" @click="next">{{ idx < items.length - 1 ? 'Next' : 'Finish' }}</button>
        <button class="link" @click="emit('exit')">Quit</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.runner { max-width: 760px; }
.card-panel { display: flex; flex-direction: column; gap: 10px; }
.tags { display: flex; gap: 6px; flex-wrap: wrap; }
.tag { font-size: 11.5px; padding: 2px 9px; border-radius: 999px; background: var(--panel-2); color: var(--muted); border: 1px solid var(--border); }
.setup { margin: 0; font-size: 15.5px; line-height: 1.6; }
.q { margin: 4px 0 0; font-size: 16px; }
.opts { display: grid; gap: 8px; }
.opt { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border: 1px solid var(--border-2); border-radius: 10px; cursor: pointer; background: var(--field); }
.opt:hover { border-color: var(--accent); }
.opt.sel { border-color: var(--accent); background: var(--accent-soft); }
.opt.good { border-color: #1f9d5a; background: rgba(31, 157, 90, 0.16); }
.opt.bad { border-color: #c2412f; background: rgba(194, 65, 47, 0.16); }
.opt input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
.opt span { flex: 1; }
.mark { font-size: 16px; }
.fb p { margin: 0 0 8px; line-height: 1.55; }
.how { background: var(--panel-2); border-radius: 10px; padding: 10px 14px; }
.how ol { margin: 6px 0 0; padding-left: 20px; display: grid; gap: 4px; line-height: 1.5; }
.row { display: flex; gap: 12px; align-items: center; }
.link { background: none; border: 0; padding: 0; color: var(--muted); cursor: pointer; }
.pos { color: var(--good); }
.neg { color: var(--blunder); }
</style>
