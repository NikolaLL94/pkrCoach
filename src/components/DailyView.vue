<script setup lang="ts">
import { computed } from 'vue'
import { useGame } from '../composables/useGame'
import { useProgress } from '../composables/useProgress'
import { allLessons } from '../engine/course'
import { currentDay, PLAN } from '../engine/plan30'
import { isDue } from '../engine/rangeLearn'
import { BADGES, blockProgress, dailyMenu, secondsOn, titleOf, totalSeconds, weekDays, xpForLevel } from '../engine/progress'
import { computeStats, LEAK_INFO } from '../engine/stats'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const g = useGame()
const s = g.settings
const p = useProgress()
const day = p.today
const mins = computed(() => Math.floor(secondsOn(p.progress, day.value) / 60))
const goal = computed(() => p.progress.goalMin)
const pct = computed(() => Math.min(100, Math.round((secondsOn(p.progress, day.value) / (goal.value * 60)) * 100)))
const ring = computed(() => `conic-gradient(var(--accent) ${pct.value * 3.6}deg, var(--panel-2) 0)`)
const rangesDue = computed(() => Object.values(s.rangeLab).filter((x) => isDue(x, day.value)).length)
const leakTag = computed(() => s.focusLeak || computeStats(g.records.value).leaks[0]?.tag || '')
const planDay = computed(() => (s.plan30.start ? PLAN[Math.min(PLAN.length, currentDay(s.plan30.start)) - 1]?.title ?? null : null))
const menu = computed(() => dailyMenu(goal.value, {
  rangesDue: rangesDue.value,
  topLeak: leakTag.value ? LEAK_INFO[leakTag.value]?.title : undefined,
  nextLesson: allLessons().find((l) => !s.courseDone.includes(l.id))?.title,
  planDayTitle: planDay.value,
}))
const week = computed(() => weekDays(day.value).map((d) => ({ d, min: Math.floor(secondsOn(p.progress, d) / 60), hit: secondsOn(p.progress, d) >= goal.value * 60, today: d === day.value })))
const weekHit = computed(() => week.value.filter((x) => x.hit).length)
const hours = computed(() => (totalSeconds(p.progress) / 3600).toFixed(1))
const L = p.level
const dayName = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })
const t = p.progress.totals
const GOALS = [15, 20, 30, 45, 60]
</script>

<template>
  <div class="daily">
    <section class="card-panel top">
      <div class="ringwrap">
        <div class="ring" :style="{ background: ring }" role="img" :aria-label="`${mins} of ${goal} minutes today`"><div class="in"><b>{{ mins }}</b><span>/ {{ goal }} min</span></div></div>
      </div>
      <div class="info">
        <h2>{{ pct >= 100 ? 'Goal reached. Nice work.' : `${Math.max(0, goal - mins)} minutes left today` }}</h2>
        <p class="muted small">Only active time counts: the tab must be visible and you must have clicked, typed or scrolled in the last minute.</p>
        <div class="stats">
          <div><b>🔥 {{ p.streak.value.current }}</b><span>day streak (best {{ p.streak.value.best }})</span></div>
          <div><b>{{ weekHit }}/7</b><span>days on goal this week</span></div>
          <div><b>{{ hours }} h</b><span>total study time</span></div>
        </div>
        <label class="small goal">Daily goal
          <select :value="goal" @change="p.setGoal(Number(($event.target as HTMLSelectElement).value))"><option v-for="m in GOALS" :key="m" :value="m">{{ m }} minutes</option></select>
        </label>
      </div>
    </section>

    <section class="card-panel">
      <div class="lvl"><b>Level {{ L.level }} · {{ titleOf(L.level) }}</b><span class="muted small">{{ p.xp.value }} XP · {{ xpForLevel(L.level + 1) - p.xp.value }} to level {{ L.level + 1 }}</span></div>
      <div class="bar" role="progressbar" :aria-valuenow="L.pct" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: L.pct + '%' }" /></div>
      <p class="muted small">XP: 2 per minute of active study, 1 to 3 per coached decision (more for better ones), 1 to 12 per drill, range or scenario, and +25 for reaching the daily goal. Mistakes still earn XP, because they are how you learn.</p>
    </section>

    <section class="card-panel">
      <h3>Today's {{ goal }}-minute session</h3>
      <ol class="blocks">
        <li v-for="b in menu" :key="b.cat" :class="{ done: blockProgress(p.progress, day, b) >= 1 }">
          <div class="bt"><b>{{ b.title }}</b><span class="muted small">{{ b.minutes }} min</span></div>
          <p class="muted small">{{ b.why }}</p>
          <div class="bar thin"><i :style="{ width: Math.round(blockProgress(p.progress, day, b) * 100) + '%' }" /></div>
          <button :class="{ primary: blockProgress(p.progress, day, b) < 1 }" @click="emit('go', b.tab)">{{ blockProgress(p.progress, day, b) >= 1 ? 'Done · open again' : b.cta }}</button>
        </li>
      </ol>
      <p class="muted small">Blocks fill up from the time you spend on the matching screens (drills, learning, tables, review). Any order is fine, and extra time anywhere still counts towards the goal.</p>
    </section>

    <section class="card-panel">
      <h3>This week</h3>
      <div class="week">
        <div v-for="w in week" :key="w.d" class="wd" :class="{ hit: w.hit, today: w.today }"><span>{{ dayName(w.d) }}</span><b>{{ w.min }}</b><small>min</small></div>
      </div>
      <p class="muted small">One rest day in any seven does not break your streak.</p>
    </section>

    <section class="card-panel">
      <h3>Badges <span class="muted small">{{ p.earned.value.length }}/{{ BADGES.length }}</span></h3>
      <div class="badges">
        <div v-for="b in BADGES" :key="b.id" class="bd" :class="{ on: p.progress.badges[b.id] }" :title="b.desc">
          <i>{{ b.icon }}</i><b>{{ b.title }}</b><span class="muted small">{{ b.desc }}</span>
        </div>
      </div>
      <p class="muted small">{{ t.decisions }} coached decisions ({{ t.best }} best) · {{ t.drills }} drill answers · {{ t.ranges }} ranges painted · {{ t.scenarios }} scenarios · {{ t.lessons }} lessons</p>
    </section>

    <section class="card-panel">
      <h3>Is 30 minutes a day enough?</h3>
      <p class="small">Honest answer: it is enough to become a winning micro-stakes player if the time is <b>deliberate</b>, but it is not magic and nothing here is a guarantee.</p>
      <ul class="small">
        <li>Consistency beats length. 30 focused minutes a day (about 15 hours a month) builds more than one long weekend session, because spaced repetition is how ranges and maths stay in your head.</li>
        <li>Quality matters more than the clock. Reviewing your biggest mistakes and drilling one leak at a time moves you faster than playing on autopilot.</li>
        <li>What 30 minutes will not give you is volume. Real skill also needs thousands of hands against real opponents. Treat this app as the study and coaching part, and add real hands on top, with a limit you can afford.</li>
        <li>Realistic timeline: solid basics in 4 to 8 weeks, a measurable edge at the lowest stakes in a few months. Add a longer review (about 60 to 90 minutes) once a week to speed that up.</li>
      </ul>
    </section>
    <p class="muted small"><button class="link" @click="p.reset()">Reset progress</button> (streaks, XP and badges only; your hands and settings stay.)</p>
  </div>
</template>

<style scoped>
.daily { display: grid; gap: 14px; max-width: 900px; margin: 0 auto; }
.top { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; }
.ring { width: 150px; height: 150px; border-radius: 50%; display: grid; place-items: center; }
.ring .in { width: 118px; height: 118px; border-radius: 50%; background: var(--panel); display: grid; place-content: center; text-align: center; }
.ring b { font-size: 34px; line-height: 1; }
.ring span { font-size: 12px; color: var(--muted); }
.info { flex: 1; min-width: 240px; display: grid; gap: 8px; }
.stats { display: flex; gap: 20px; flex-wrap: wrap; }
.stats div { display: grid; }
.stats b { font-size: 20px; }
.stats span { font-size: 12px; color: var(--muted); }
.goal select { margin-left: 8px; }
.lvl { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px; }
.bar { height: 10px; background: var(--panel-2); border-radius: 999px; overflow: hidden; margin: 8px 0; }
.bar.thin { height: 6px; }
.bar i { display: block; height: 100%; background: var(--accent); }
.blocks { list-style: none; padding: 0; margin: 8px 0; display: grid; gap: 10px; }
.blocks li { background: var(--panel-2); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; display: grid; gap: 4px; }
.blocks li.done { border-color: var(--accent); }
.bt { display: flex; justify-content: space-between; gap: 8px; }
.blocks button { justify-self: start; }
.week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin: 8px 0; }
.wd { display: grid; justify-items: center; padding: 8px 2px; border-radius: 8px; background: var(--panel-2); border: 1px solid var(--border); }
.wd.hit { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.wd.today { outline: 2px solid var(--text); outline-offset: 1px; }
.wd small { font-size: 10px; opacity: 0.8; }
.badges { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; margin: 8px 0; }
.bd { display: grid; gap: 2px; padding: 10px; border-radius: 10px; border: 1px dashed var(--border); opacity: 0.55; }
.bd.on { opacity: 1; border-style: solid; border-color: var(--accent); background: var(--panel-2); }
.bd i { font-style: normal; font-weight: 700; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--panel-2); border: 1px solid var(--border); font-size: 12px; }
.bd.on i { background: var(--accent); color: var(--accent-ink); }
.link { background: none; border: 0; padding: 0; color: var(--accent); text-decoration: underline; cursor: pointer; font-size: inherit; }
@media (max-width: 640px) { .week { gap: 3px; } }
</style>
