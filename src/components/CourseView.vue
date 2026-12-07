<script setup lang="ts">
import { computed, ref } from 'vue'
import { useProgress } from '../composables/useProgress'
import { useGame } from '../composables/useGame'
import { courseModules } from '../engine/course'
import type { GoTab } from '../engine/course'

const emit = defineEmits<{ (e: 'go', tab: GoTab): void }>()
const g = useGame()
const s = g.settings
const modules = courseModules()
const total = modules.reduce((n, m) => n + m.lessons.length, 0)
const done = computed(() => new Set(s.courseDone))
const doneCount = computed(() => modules.reduce((n, m) => n + m.lessons.filter((l) => done.value.has(l.id)).length, 0))
const active = ref(modules[0]!.id)
const mod = computed(() => modules.find((m) => m.id === active.value) ?? modules[0]!)
const open = ref<string | null>(null)
const shown = ref<Set<string>>(new Set())

const modDone = (id: string) => {
  const m = modules.find((x) => x.id === id)!
  return m.lessons.filter((l) => done.value.has(l.id)).length
}
function toggleDone(id: string) {
  if (!done.value.has(id)) useProgress().award('lesson', true)
  s.courseDone = done.value.has(id) ? s.courseDone.filter((x) => x !== id) : [...s.courseDone, id]
}
function reveal(id: string) {
  const n = new Set(shown.value)
  if (n.has(id)) n.delete(id)
  else n.add(id)
  shown.value = n
}
const nextLesson = computed(() => modules.flatMap((m) => m.lessons).find((l) => !done.value.has(l.id)) ?? null)
function jump(id: string) {
  const m = modules.find((x) => x.lessons.some((l) => l.id === id))
  if (!m) return
  active.value = m.id
  open.value = id
}
</script>

<template>
  <div class="course">
    <section class="card-panel head">
      <h3>Course: from preflop to exploits</h3>
      <div class="bar"><div class="fill" :style="{ width: (doneCount / total) * 100 + '%' }" /></div>
      <p class="muted small">{{ doneCount }} of {{ total }} lessons learned. Each lesson gives the idea, why it matters, how to work it out yourself, one rule to remember and a self-check.</p>
      <p v-if="nextLesson" class="small">Next: <button class="link" @click="jump(nextLesson.id)">{{ nextLesson.title }}</button></p>
    </section>

    <nav class="mods" aria-label="Modules">
      <button v-for="m in modules" :key="m.id" :class="{ on: m.id === active }" @click="active = m.id; open = null">
        <span class="num">{{ m.n }}</span>
        <span class="t">{{ m.title }}</span>
        <span class="muted small">{{ modDone(m.id) }}/{{ m.lessons.length }}</span>
      </button>
    </nav>

    <section class="card-panel">
      <h3>{{ mod.n }}. {{ mod.title }}</h3>
      <p class="muted small">{{ mod.blurb }}</p>
      <article v-for="l in mod.lessons" :key="l.id" class="lesson" :class="{ ok: done.has(l.id), open: open === l.id }">
        <header>
          <button class="tick" :aria-pressed="done.has(l.id)" :aria-label="done.has(l.id) ? 'Mark not learned' : 'Mark learned'" @click="toggleDone(l.id)">{{ done.has(l.id) ? '✓' : '' }}</button>
          <button class="title" :aria-expanded="open === l.id" @click="open = open === l.id ? null : l.id">
            <b>{{ l.title }}</b>
            <span class="muted small">{{ l.summary }}</span>
          </button>
        </header>
        <div v-if="open === l.id" class="body">
          <p><b>Why it matters.</b> {{ l.why }}</p>
          <p><b>How to work it out.</b> {{ l.how }}</p>
          <p class="rule"><b>Remember:</b> {{ l.rule }}</p>
          <div class="check">
            <b>Check yourself:</b> {{ l.check.q }}
            <button class="link" @click="reveal(l.id)">{{ shown.has(l.id) ? 'Hide answer' : 'Show answer' }}</button>
            <p v-if="shown.has(l.id)" class="ans">{{ l.check.a }}</p>
          </div>
          <p class="practice"><b>Practise:</b> {{ l.practice }}
            <button v-if="l.go" class="link" @click="emit('go', l.go)">Open</button>
          </p>
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
.course { display: flex; flex-direction: column; gap: 12px; max-width: 920px; }
.bar { height: 6px; border-radius: 3px; background: var(--border); overflow: hidden; margin: 6px 0; }
.fill { height: 100%; background: var(--accent); }
.mods { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 6px; }
.mods button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 8px; text-align: left; }
.mods .on { background: var(--accent); color: #0b1620; }
.mods .on .muted { color: #0b1620; }
.num { font-weight: 800; font-size: 15px; }
.t { font-size: 12.5px; line-height: 1.25; }
.lesson { border-top: 1px solid var(--border); padding: 8px 0; }
.lesson.ok { opacity: 0.75; }
header { display: flex; gap: 10px; align-items: flex-start; }
.tick { flex: 0 0 24px; width: 24px; height: 24px; padding: 0; border-radius: 6px; }
.lesson.ok .tick { background: var(--accent); color: #0b1620; }
.title { flex: 1; display: flex; flex-direction: column; gap: 1px; text-align: left; background: none; border: 0; padding: 0; color: inherit; cursor: pointer; font-size: 14px; }
.body { margin: 8px 0 2px 34px; font-size: 13.5px; line-height: 1.55; color: var(--text-2); }
.body p { margin: 6px 0; }
.rule { color: var(--accent); }
.ans { padding: 6px 8px; border-left: 3px solid var(--accent); background: var(--panel-2); border-radius: 4px; }
.link { background: none; border: 0; padding: 0 0 0 6px; color: var(--accent); text-decoration: underline; cursor: pointer; font-size: inherit; }
</style>
