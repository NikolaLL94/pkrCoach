<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { buildReplays } from '../engine/hhReplay'
import type { Grade, ReplayHand } from '../engine/hhReplay'
import type { Review } from '../engine/hhReview'
import HandReplayer from './HandReplayer.vue'
import FindingsList from './FindingsList.vue'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const text = ref('')
const hero = ref('')
const review = ref<Review | null>(null)
const replays = ref<ReplayHand[]>([])
const filter = ref<'review' | 'all' | Grade | 'losses' | 'wins' | 'showdown'>('review')
const sel = ref<string | null>(null)
const shown = ref(40)
const busy = ref(false)
const err = ref('')

async function pick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  err.value = ''
  if (f.size > 20_000_000) { err.value = 'That file is too large (limit 20 MB).'; return }
  text.value = await f.text()
}
function run() {
  err.value = ''
  busy.value = true
  setTimeout(() => {
    try {
      const set = buildReplays(text.value, hero.value.trim() || undefined)
      review.value = set.review
      replays.value = set.hands
      filter.value = set.hands.some((h) => h.grade === 'wrong' || h.grade === 'medium') ? 'review' : 'all'
      shown.value = 40
      sel.value = list.value[0]?.id ?? null
    } catch { err.value = 'Could not read that file.' }
    busy.value = false
  }, 0)
}
const count = (g: Grade) => replays.value.filter((h) => h.grade === g).length
const BIG = 8
const list = computed(() => {
  const all = replays.value
  const f = filter.value
  return f === 'all' ? all : f === 'review' ? all.filter((h) => h.grade === 'wrong' || h.grade === 'medium')
    : f === 'losses' ? [...all].filter((h) => h.resultBB <= -BIG).sort((a, b) => a.resultBB - b.resultBB)
    : f === 'wins' ? [...all].filter((h) => h.resultBB >= BIG).sort((a, b) => b.resultBB - a.resultBB)
    : f === 'showdown' ? all.filter((h) => h.showdown) : all.filter((h) => h.grade === f)
})
const selIdx = computed(() => list.value.findIndex((h) => h.id === sel.value))
const current = computed(() => list.value[selIdx.value] ?? null)
watch(filter, () => { shown.value = 40; sel.value = list.value[0]?.id ?? null })
const step = (d: number) => { const n = list.value[selIdx.value + d]; if (n) sel.value = n.id }
const FILTERS = computed(() => [
  { id: 'review' as const, label: 'Needs review', n: count('wrong') + count('medium') },
  { id: 'wrong' as const, label: 'Wrong', n: count('wrong') },
  { id: 'medium' as const, label: 'Medium', n: count('medium') },
  { id: 'good' as const, label: 'Good', n: count('good') },
  { id: 'ok' as const, label: 'OK', n: count('ok') },
  { id: 'losses' as const, label: `Big losses (${BIG}bb+)`, n: replays.value.filter((h) => h.resultBB <= -BIG).length },
  { id: 'wins' as const, label: `Big wins`, n: replays.value.filter((h) => h.resultBB >= BIG).length },
  { id: 'showdown' as const, label: 'Showdowns', n: replays.value.filter((h) => h.showdown).length },
  { id: 'all' as const, label: 'All hands', n: replays.value.length },
])
const GT = { wrong: 'Wrong', medium: 'Medium', ok: 'OK', good: 'Good' } as const
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + '%' : '-')
const nameOf = computed(() => review.value?.hero ?? '')
const short = (t: string) => t.replace(/^\d{4}\/\d\d\/\d\d /, '').replace(/ CET$/, '')
</script>

<template>
  <div class="hh">
    <section class="card-panel">
      <h2>Review a hand history</h2>
      <p class="muted">Paste or upload the hand history from your poker site (CoinPoker format works today). The app finds the mistakes that cost you the most and tells you what to practise. Everything is read in your browser and nothing is uploaded.</p>
      <div class="row">
        <label class="file">Choose a .txt file<input type="file" accept=".txt,text/plain" @change="pick" /></label>
        <label class="small muted">Your player name (optional)<input v-model="hero" placeholder="auto-detected" /></label>
      </div>
      <textarea v-model="text" rows="6" placeholder="Paste hands here, for example: CoinPoker Hand #277546700001: NLH (50/100/13) ..." aria-label="Hand history text" />
      <div class="row"><button class="primary" :disabled="!text.trim() || busy" @click="run">{{ busy ? 'Reading...' : 'Analyse my play' }}</button><button v-if="text" @click="text = ''; review = null">Clear</button><span v-if="err" class="neg small">{{ err }}</span></div>
    </section>

    <template v-if="review">
      <p v-for="w in review.warnings" :key="w" class="warn card-panel">{{ w }}</p>

      <template v-if="review.heroHands">
        <section class="kpis">
          <div class="card-panel kpi"><b>{{ review.activeHands }}</b><span>Hands you played (player {{ nameOf }})</span></div>
          <div class="card-panel kpi"><b>{{ pct(review.vpip, review.activeHands) }}</b><span>Played voluntarily</span></div>
          <div class="card-panel kpi"><b>{{ pct(review.pfr, review.activeHands) }}</b><span>Raised preflop</span></div>
          <div class="card-panel kpi"><b>{{ review.limps }}</b><span>Open-limps</span></div>
        </section>
        <p v-if="review.awayHands" class="muted small">{{ review.awayHands }} hands in a long no-action stretch are left out of these numbers (see the first finding).</p>
        <p class="muted small">{{ review.activeHands < 100 ? 'Under 100 hands is a small sample: treat these as individual mistakes to fix, not a verdict on your style.' : 'Percentages get more reliable above a few hundred hands.' }}</p>

        <section v-if="review.tourneys.length > 1 || review.tourneys[0]" class="card-panel">
          <h3>By tournament</h3>
          <table class="t"><thead><tr><th>Game</th><th>Hands</th><th>Played</th><th>Raised</th><th>Stack (bb)</th></tr></thead>
            <tbody><tr v-for="t in review.tourneys" :key="t.name"><td>{{ t.name }}<br /><span class="muted small">{{ short(t.start) }} to {{ short(t.end) }}</span></td><td>{{ t.hands }}</td><td>{{ pct(t.vpip, t.hands) }}</td><td>{{ pct(t.pfr, t.hands) }}</td><td>{{ t.startBB }} to {{ t.endBB }}</td></tr></tbody></table>
        </section>

        <section v-if="replays.length" class="card-panel replay">
          <h3>Replay your hands</h3>
          <p class="muted small">Every hand is graded: <b>Wrong</b> (a big preflop or river mistake), <b>Medium</b> (a smaller leak), <b>OK</b> (nothing flagged) or <b>Good</b>. Open one and step through it action by action. The grades come from rules of thumb, not a solver, so treat them as pointers to review.</p>
          <div class="filters" role="group" aria-label="Filter hands">
            <button v-for="x in FILTERS" :key="x.id" :class="{ on: filter === x.id }" :aria-pressed="filter === x.id" @click="filter = x.id">{{ x.label }} <span class="n">{{ x.n }}</span></button>
          </div>
          <div v-if="list.length" class="split">
            <ul class="hlist" aria-label="Hands">
              <li v-for="h in list.slice(0, shown)" :key="h.id">
                <button :class="{ sel: h.id === sel }" @click="sel = h.id">
                  <span class="chip" :class="'g-' + h.grade">{{ GT[h.grade] }}</span>
                  <b>{{ h.heroCards.join(' ') }}</b>
                  <span class="muted small">{{ h.pos ?? '' }} · {{ h.stackBB.toFixed(0) }}bb</span>
                  <span :class="h.resultBB >= 0 ? 'pos-n' : 'neg-n'" class="r">{{ h.resultBB > 0 ? '+' : '' }}{{ h.resultBB }}</span>
                  <span v-if="h.flags[0]" class="muted small why">{{ h.flags[0].title }}</span>
                </button>
              </li>
              <li v-if="list.length > shown"><button class="more" @click="shown += 40">Show {{ Math.min(40, list.length - shown) }} more of {{ list.length - shown }}</button></li>
            </ul>
            <div v-if="current" class="rpwrap"><HandReplayer :hand="current" :has-prev="selIdx > 0" :has-next="selIdx < list.length - 1" @prev="step(-1)" @next="step(1)" /></div>
          </div>
          <p v-else class="muted">No hands in this group.</p>
        </section>

        <FindingsList :findings="review.findings" :strengths="review.strengths" empty-text="No clear preflop leaks found in these hands. Nice. Try a bigger sample, or review postflop play in Study." @go="(t) => emit('go', t)" />
        <p class="muted small">These checks are rules of thumb for preflop decisions (seat ranges, short-stack shoves and pot odds). They do not judge postflop lines, so use Study for those.</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.hh { display: grid; gap: 14px; max-width: 1200px; }
textarea { width: 100%; font-family: ui-monospace, monospace; font-size: 12px; padding: 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg); color: var(--text); margin: 10px 0; resize: vertical; box-sizing: border-box; }
.row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
.file input { display: block; margin-top: 4px; }
.file, .row label { display: grid; gap: 4px; font-size: 13px; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.kpi { display: grid; gap: 4px; } .kpi b { font-size: 26px; }
.t { width: 100%; border-collapse: collapse; font-size: 14px; }
.t th, .t td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
.t th { font-size: 11px; text-transform: uppercase; color: var(--muted); }
.warn { color: var(--warn); }
.filters { display: flex; gap: 6px; flex-wrap: wrap; margin: 10px 0; }
.filters button { font-size: 12.5px; }
.filters button.on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.filters .n { opacity: 0.75; margin-left: 4px; }
.split { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 14px; align-items: start; }
.hlist { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; max-height: 640px; overflow: auto; }
.hlist button { width: 100%; display: grid; grid-template-columns: auto auto 1fr auto; gap: 2px 8px; align-items: center; text-align: left; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--border); background: var(--panel-2); cursor: pointer; color: var(--text); }
.hlist button.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.hlist .why { grid-column: 1 / -1; }
.hlist .more { text-align: center; display: block; }
.chip.g-wrong { background: #7a1f1f; color: #fff; }
.chip.g-medium { background: #8a6200; color: #fff; }
.chip.g-ok { background: var(--panel); border: 1px solid var(--border); }
.chip.g-good { background: #1f6b3a; color: #fff; }
@media (max-width: 860px) { .split { grid-template-columns: 1fr; } .hlist { max-height: 240px; } }
</style>
