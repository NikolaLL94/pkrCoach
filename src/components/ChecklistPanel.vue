<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Analysis } from '../engine/coach'
import { CHECKLIST, GROUPS, liveValues } from '../engine/checklist'

const props = defineProps<{ analysis: Analysis | null }>()

const live = computed(() => liveValues(props.analysis))
const open = ref<number | null>(null)
const done = ref<Set<number>>(new Set())
// a new decision starts a fresh checklist
watch(
  () => (props.analysis ? `${props.analysis.handNo}-${props.analysis.actionIndex}` : ''),
  () => {
    done.value = new Set()
    open.value = null
  },
)
const progress = computed(() => Math.round((done.value.size / CHECKLIST.length) * 100))
const toggleDone = (n: number) => {
  const s = new Set(done.value)
  if (s.has(n)) s.delete(n)
  else s.add(n)
  done.value = s
}
const items = (g: string) => CHECKLIST.filter((c) => c.group === g)
</script>

<template>
  <div class="check">
    <div class="top">
      <b>10 things to check before you act</b>
      <span class="muted small">{{ done.size }}/10</span>
    </div>
    <div class="bar" aria-hidden="true"><div class="fill" :style="{ width: progress + '%' }" /></div>
    <p v-if="!analysis" class="muted small">Tap an item to see why it matters and how to work it out. Get a hint to fill in this hand's numbers.</p>

    <section v-for="g in GROUPS" :key="g" class="grp">
      <h4>{{ g }}</h4>
      <article v-for="c in items(g)" :key="c.n" class="row" :class="{ done: done.has(c.n), open: open === c.n }">
        <header>
          <button class="tick" :aria-label="done.has(c.n) ? 'Mark not checked' : 'Mark checked'" :aria-pressed="done.has(c.n)" @click="toggleDone(c.n)">
            {{ done.has(c.n) ? '✓' : c.n }}
          </button>
          <button class="head" :aria-expanded="open === c.n" @click="open = open === c.n ? null : c.n">
            <span class="t">{{ c.title }} <span class="key">{{ c.key }}</span></span>
            <span class="q muted">{{ c.ask }}</span>
          </button>
        </header>
        <p v-if="live[c.n]" class="live"><b>This hand:</b> {{ live[c.n] }}</p>
        <div v-if="open === c.n" class="more">
          <p><b>Why it matters.</b> {{ c.why }}</p>
          <p><b>How to work it out.</b> {{ c.how }}</p>
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
.check { display: flex; flex-direction: column; gap: 8px; }
.top { display: flex; justify-content: space-between; align-items: baseline; }
.bar { height: 5px; border-radius: 3px; background: var(--border); overflow: hidden; }
.fill { height: 100%; background: var(--accent); transition: width 0.2s; }
h4 { margin: 8px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
.row { border: 1px solid var(--border); border-radius: 8px; padding: 6px 8px; margin-bottom: 5px; background: var(--panel-2); }
.row.done { opacity: 0.7; }
.row.open { border-color: var(--accent); }
header { display: flex; gap: 8px; align-items: flex-start; }
.tick { flex: 0 0 26px; width: 26px; height: 26px; padding: 0; border-radius: 50%; font-weight: 700; font-size: 12px; }
.row.done .tick { background: var(--accent); color: #0b1620; }
.head { flex: 1; text-align: left; background: none; border: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; cursor: pointer; color: inherit; }
.t { font-weight: 600; font-size: 13px; }
.key { margin-left: 4px; font-size: 10px; padding: 0 5px; border-radius: 4px; background: var(--border); color: var(--muted); }
.q { font-size: 12px; }
.live { margin: 5px 0 0 34px; font-size: 12.5px; color: var(--accent); line-height: 1.4; }
.more { margin: 6px 0 0 34px; font-size: 12.5px; line-height: 1.5; color: var(--text-2); }
.more p { margin: 4px 0; }
</style>
