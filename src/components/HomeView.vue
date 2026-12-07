<script setup lang="ts">
import { isDue } from '../engine/rangeLearn'
import { computed } from 'vue'
import { useGame } from '../composables/useGame'
import { allLessons } from '../engine/course'
import { computeStats } from '../engine/stats'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const g = useGame()
const s = g.settings
const stats = computed(() => computeStats(g.records.value))
const lessons = allLessons()
const learned = computed(() => lessons.filter((l) => s.courseDone.includes(l.id)).length)
const next = computed(() => lessons.find((l) => !s.courseDone.includes(l.id)))
const drillAcc = computed(() => {
  const d = Object.values(s.drill)
  const seen = d.reduce((a, x) => a + x.seen, 0)
  const right = d.reduce((a, x) => a + x.right, 0)
  return seen ? Math.round((right / seen) * 100) : null
})
const rangesDue = computed(() => Object.values(s.rangeLab).filter((p) => isDue(p, new Date().toISOString().slice(0, 10))).length)
const planDone = computed(() => (s.training.date === new Date().toISOString().slice(0, 10) ? s.training.done.length : 0))
const hello = computed(() => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
})
const fmt = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1)
</script>

<template>
  <div class="home">
    <section class="hero card-panel">
      <div>
        <h2>{{ hello }}.</h2>
        <p class="muted">Ready for a focused session? A short plan beats a long grind.</p>
      </div>
      <div class="cta">
        <button class="primary" @click="emit('go', 'daily')">Daily 30</button>
        <button @click="emit('go', 'plan')">30-day plan</button>
        <button @click="emit('go', 'sessions')">1-hour session</button>
        <button @click="emit('go', 'table')">Play hands</button>
        <button @click="emit('go', 'table6')">6-max table</button>
        <button @click="emit('go', 'ranges')">Ranges{{ rangesDue ? ` (${rangesDue} due)` : '' }}</button>
        <button @click="emit('go', 'train')">Start today's plan</button>
      </div>
    </section>

    <section class="kpis">
      <div class="card-panel kpi"><b>{{ stats.hands }}</b><span>Hands played</span></div>
      <div class="card-panel kpi"><b :class="stats.bb100 >= 0 ? 'pos' : 'neg'">{{ stats.hands ? fmt(stats.bb100) : '–' }}</b><span>bb/100 (all hands)</span></div>
      <div class="card-panel kpi"><b>{{ drillAcc === null ? '–' : drillAcc + '%' }}</b><span>Drill accuracy</span></div>
      <div class="card-panel kpi"><b>{{ planDone }}/6</b><span>Plan blocks today</span></div>
    </section>

    <section class="grid">
      <article class="card-panel">
        <h3>Course progress</h3>
        <p class="muted small">{{ learned }} of {{ lessons.length }} lessons learned</p>
        <div class="progress" role="progressbar" :aria-valuenow="learned" :aria-valuemax="lessons.length"><i :style="{ width: (learned / lessons.length) * 100 + '%' }" /></div>
        <p v-if="next" class="small next">Next: <b>{{ next.title }}</b></p>
        <button @click="emit('go', 'course')">{{ next ? 'Continue course' : 'Review course' }}</button>
      </article>
      <article class="card-panel">
        <h3>Play a friend</h3>
        <p class="muted small">Heads-up online with a friend or a bot, then a leak report for both players.</p>
        <button @click="emit('go', 'online')">Play online</button>
      </article>
      <article class="card-panel">
        <h3>Find your leaks</h3>
        <p class="muted small">See where your biggest losses come from, then train that spot.</p>
        <button @click="emit('go', 'study')">Open Study</button>
      </article>
      <article class="card-panel">
        <h3>Learn the math</h3>
        <p class="muted small">Hand strength explorer, pot odds, checklists and ranges.</p>
        <button @click="emit('go', 'learn')">Open Poker math</button>
      </article>
      <article class="card-panel">
        <h3>Tournament lab</h3>
        <p class="muted small">ICM, bubble pressure, push/fold and MTT stage coaching.</p>
        <button @click="emit('go', 'labs')">Open Labs</button>
      </article>
    </section>
  </div>
</template>

<style scoped>
.home { display: flex; flex-direction: column; gap: 16px; }
.hero { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; background: linear-gradient(135deg, var(--accent-soft), transparent 60%), var(--panel); }
.cta { display: flex; gap: 8px; flex-wrap: wrap; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
.grid article { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.grid .progress { width: 100%; }
.next { margin: 0; }
</style>
