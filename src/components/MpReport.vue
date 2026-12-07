<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { cardsToString } from '../engine/cards'
import { analyseSeat, countDecisions } from '../engine/mp'
import type { SeatAnalysis, SessionData } from '../engine/mp'
import { buildReport } from '../engine/report'
import { computeStats, LEAK_INFO } from '../engine/stats'
import type { Analysis } from '../engine/coach'
import type { Seat } from '../engine/game'

const props = defineProps<{ session: SessionData }>()
const emit = defineEmits<{ (e: 'again'): void; (e: 'go', tab: string): void }>()
const g = useGame()

const total = computed(() => countDecisions(props.session.hands))
const doneN = ref(0)
const results = ref<[SeatAnalysis, SeatAnalysis] | null>(null)
const viewSeat = ref<Seat>(props.session.you)
const saved = ref(false)
const failed = ref('')

onMounted(async () => {
  try {
    const step = () => { doneN.value++ }
    const a0 = await analyseSeat(props.session.hands, 0, Math.random, step)
    const a1 = await analyseSeat(props.session.hands, 1, Math.random, step)
    results.value = [a0, a1]
  } catch (e) {
    failed.value = e instanceof Error ? e.message : 'Analysis failed'
  }
})

const stats = computed(() => (results.value ? ([computeStats(results.value[0].records), computeStats(results.value[1].records)] as const) : null))
const report = computed(() => (stats.value ? buildReport(stats.value[viewSeat.value]) : null))
const names = computed(() => props.session.names)
const f1 = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1)
const pct = (p: { pct: number | null }) => (p.pct === null ? '-' : p.pct.toFixed(0) + '%')

const rows = computed(() => {
  const s = stats.value
  if (!s) return []
  return [
    ['Net result (bb)', f1(s[0].netBB), f1(s[1].netBB)],
    ['Net result, all-in luck removed (bb)', f1((s[0].evBB100 * s[0].hands) / 100), f1((s[1].evBB100 * s[1].hands) / 100)],
    ['Lost to decision errors (bb)', s[0].evLossTotalBB.toFixed(1), s[1].evLossTotalBB.toFixed(1)],
    ['VPIP (hands played preflop)', pct(s[0].vpip), pct(s[1].vpip)],
    ['PFR (preflop raise)', pct(s[0].pfr), pct(s[1].pfr)],
    ['3-bet', pct(s[0].threeBet), pct(s[1].threeBet)],
    ['Fold to 3-bet', pct(s[0].foldTo3Bet), pct(s[1].foldTo3Bet)],
    ['C-bet', pct(s[0].cbet), pct(s[1].cbet)],
    ['Fold to c-bet', pct(s[0].foldToCbet), pct(s[1].foldToCbet)],
    ['Went to showdown (WTSD)', pct(s[0].wtsd), pct(s[1].wtsd)],
    ['Won at showdown (W$SD)', pct(s[0].wsd), pct(s[1].wsd)],
    ['Aggression factor', s[0].af === null ? '-' : s[0].af.toFixed(1), s[1].af === null ? '-' : s[1].af.toFixed(1)],
  ]
})

interface Mistake { a: Analysis; hand: number }
const mistakes = computed<Mistake[]>(() => {
  const r = results.value?.[viewSeat.value]
  if (!r) return []
  return r.records
    .flatMap((rec) => rec.analyses.map((a) => ({ a, hand: rec.handNo })))
    .filter((m) => (m.a.evLossBB ?? 0) > 0.3 && (m.a.verdict === 'mistake' || m.a.verdict === 'blunder' || m.a.verdict === 'inaccuracy'))
    .sort((x, y) => (y.a.evLossBB ?? 0) - (x.a.evLossBB ?? 0))
    .slice(0, 6)
})
const label = (a: Analysis, key: string) => a.options.find((o) => o.key === key)?.label ?? key
const open = ref<number | null>(null)

async function saveHands() {
  const r = results.value?.[props.session.you]
  if (!r) return
  await g.importFromJSON(JSON.stringify(r.records))
  saved.value = true
}
</script>

<template>
  <div class="rep">
    <section v-if="!results && !failed" class="card-panel">
      <h3>Analysing your session…</h3>
      <p class="muted small">Checking every decision for both players: {{ doneN }} of {{ total }}.</p>
      <div class="progress"><i :style="{ width: (doneN / Math.max(1, total)) * 100 + '%' }" /></div>
    </section>
    <section v-else-if="failed" class="card-panel"><h3>Could not analyse this session</h3><p class="neg">{{ failed }}</p><button @click="emit('again')">Back to lobby</button></section>

    <template v-else-if="stats && report">
      <section class="card-panel head">
        <div>
          <h2>Session report</h2>
          <p class="muted">{{ session.hands.length }} hands · {{ names[0] }} vs {{ names[1] }} · blinds 0.5 / 1 bb</p>
        </div>
        <div class="row">
          <button class="primary" @click="emit('again')">Play again</button>
          <button :disabled="saved" @click="saveHands">{{ saved ? 'Saved to Hands' : 'Save my hands' }}</button>
        </div>
      </section>

      <section class="card-panel">
        <h3>Side by side</h3>
        <div class="tablewrap">
          <table>
            <thead><tr><th></th><th :class="{ me: session.you === 0 }">{{ names[0] }}<span v-if="session.you === 0"> (you)</span></th><th :class="{ me: session.you === 1 }">{{ names[1] }}<span v-if="session.you === 1"> (you)</span></th></tr></thead>
            <tbody><tr v-for="r in rows" :key="r[0]"><td>{{ r[0] }}</td><td>{{ r[1] }}</td><td>{{ r[2] }}</td></tr></tbody>
          </table>
        </div>
        <p class="small muted">Short sessions are noisy: percentages on fewer than about 20 chances are not reliable, and results swing a lot in {{ session.hands.length }} hands.</p>
      </section>

      <div class="modes" role="tablist">
        <button :class="{ on: viewSeat === session.you }" @click="viewSeat = session.you">Your leaks</button>
        <button :class="{ on: viewSeat !== session.you }" @click="viewSeat = (1 - session.you) as Seat">{{ names[1 - session.you] }}'s leaks</button>
      </div>

      <section class="card-panel">
        <h3>Grade: {{ report.grade }}</h3>
        <p class="muted small">{{ report.gradeNote }}</p>
        <div v-if="report.leaks.length">
          <h4>Biggest leaks</h4>
          <article v-for="l in report.leaks.slice(0, 4)" :key="l.tag" class="leak">
            <b>{{ LEAK_INFO[l.tag]?.title ?? l.tag }}</b> <span class="muted small">{{ l.count }}× · {{ l.evLossBB.toFixed(1) }}bb lost</span>
            <p class="small">{{ l.fix }}</p>
            <p class="small muted">Drill: {{ l.drill }}</p>
          </article>
        </div>
        <p v-else class="muted">No repeated leak showed up in this session.</p>
        <div v-if="report.benchmarks.some((b) => b.flag === 'low' || b.flag === 'high')">
          <h4>Stats outside the reference range</h4>
          <ul class="bench"><li v-for="b in report.benchmarks.filter((x) => x.flag === 'low' || x.flag === 'high')" :key="b.id"><b>{{ b.label }} {{ b.value?.toFixed(0) }}%</b> ({{ b.lo }}-{{ b.hi }}% expected, {{ b.flag === 'low' ? 'too low' : 'too high' }}). {{ b.fix }}</li></ul>
        </div>
      </section>

      <section class="card-panel">
        <h3>Biggest mistakes</h3>
        <p v-if="!mistakes.length" class="muted">No decision lost a meaningful amount of equity-adjusted value.</p>
        <article v-for="(m, i) in mistakes" :key="i" class="mist">
          <button class="mhead" :aria-expanded="open === i" @click="open = open === i ? null : i">
            <span class="badge" :class="m.a.verdict">{{ m.a.verdict }}</span>
            <span>Hand {{ m.hand }} · {{ m.a.street }} · {{ cardsToString(m.a.hole) }}<template v-if="m.a.board.length"> on {{ cardsToString(m.a.board) }}</template></span>
            <b class="neg">-{{ (m.a.evLossBB ?? 0).toFixed(1) }}bb</b>
          </button>
          <p class="small">{{ m.a.headline }}</p>
          <p class="small muted">Played: {{ label(m.a, m.a.chosenKey) }} · Better: {{ label(m.a, m.a.recommendedKey) }}</p>
          <div v-if="open === i" class="more small">
            <p v-for="(d, j) in m.a.details" :key="'d' + j">{{ d }}</p>
            <p v-for="(d, j) in m.a.why" :key="'w' + j" class="muted">{{ d }}</p>
          </div>
        </article>
        <div class="row"><button @click="emit('go', 'study')">Open Study to drill this</button><button @click="emit('go', 'plan')">30-day plan</button></div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.rep { display: flex; flex-direction: column; gap: 14px; max-width: 900px; }
.head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.row { display: flex; gap: 10px; flex-wrap: wrap; }
.tablewrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 7px 10px; border-bottom: 1px solid var(--border); text-align: right; }
th:first-child, td:first-child { text-align: left; }
th.me { color: var(--accent); }
.leak { padding: 8px 0; border-top: 1px solid var(--border); }
.leak p { margin: 2px 0; }
.bench { margin: 6px 0 0; padding-left: 18px; display: grid; gap: 4px; font-size: 13.5px; }
.mist { padding: 10px 0; border-top: 1px solid var(--border); }
.mist p { margin: 3px 0; }
.mhead { display: flex; gap: 10px; align-items: center; width: 100%; text-align: left; background: none; border: 0; padding: 0; justify-content: space-between; color: var(--text); }
.mhead:hover:not(:disabled) { background: none; }
.badge { font-size: 11px; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: var(--panel-2); }
.badge.blunder { color: var(--blunder); } .badge.mistake { color: var(--bad); } .badge.inaccuracy { color: var(--warn); }
.more { background: var(--panel-2); border-radius: 8px; padding: 8px 12px; margin-top: 6px; }
.neg { color: var(--blunder); }
</style>
