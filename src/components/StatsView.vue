<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { askClaude, buildReviewPrompt } from '../engine/review'
import { DEPTH_BUCKETS, LEAK_INFO, computeStats, filterByDepth, leakTitle } from '../engine/stats'
import { STYLES } from '../engine/styles'
import { buildReport } from '../engine/report'
import ResultChart from './ResultChart.vue'

const g = useGame()
const scope = ref<'all' | 'session'>('all')
const styleFilter = ref('all')
const depthFilter = ref('all')
const formatFilter = ref<'all' | 'cash' | 'match'>('all')

const records = computed(() => {
  let r = scope.value === 'session' ? g.sessionRecords.value : g.records.value
  if (styleFilter.value !== 'all') r = r.filter((x) => x.styleId === styleFilter.value)
  if (formatFilter.value !== 'all') r = r.filter((x) => x.gameMode === formatFilter.value)
  return filterByDepth(r, depthFilter.value)
})
const stats = computed(() => computeStats(records.value))

const report = computed(() => buildReport(stats.value))
const f1 = (n: number) => n.toFixed(1)
const sign = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1)
const pc = (p: { pct: number | null; n: number; d: number }) => (p.pct === null ? '-' : `${p.pct.toFixed(0)}%`)
const sub = (p: { n: number; d: number }) => `${p.n}/${p.d}`

const rows = computed(() => {
  const s = stats.value
  return [
    { k: 'VPIP', v: pc(s.vpip), s: sub(s.vpip), hint: 'HU reg range: ~60-80%' },
    { k: 'PFR', v: pc(s.pfr), s: sub(s.pfr), hint: 'HU reg range: ~45-65%' },
    { k: '3-bet', v: pc(s.threeBet), s: sub(s.threeBet), hint: 'Typically ~10-16%' },
    { k: 'Fold to 3-bet', v: pc(s.foldTo3Bet), s: sub(s.foldTo3Bet), hint: 'Typically ~45-60%' },
    { k: 'C-bet flop', v: pc(s.cbet), s: sub(s.cbet), hint: 'Typically ~55-75%' },
    { k: 'Fold to c-bet', v: pc(s.foldToCbet), s: sub(s.foldToCbet), hint: 'Typically ~35-50%' },
    { k: 'Fold to turn bet', v: pc(s.foldToTurnBet), s: sub(s.foldToTurnBet), hint: 'Typically ~40-50%' },
    { k: 'Fold to river bet', v: pc(s.foldToRiverBet), s: sub(s.foldToRiverBet), hint: 'Typically ~45-60%' },
    { k: 'River calls that win', v: pc(s.riverCallWin), s: sub(s.riverCallWin), hint: 'Should be ~ 35-50% if bluff-catching well' },
    { k: 'WTSD', v: pc(s.wtsd), s: sub(s.wtsd), hint: 'Typically ~30-38%' },
    { k: 'W$SD', v: pc(s.wsd), s: sub(s.wsd), hint: 'Typically ~48-56%' },
    { k: 'Agg factor', v: s.af === null ? '-' : s.af === Infinity ? 'inf' : s.af.toFixed(1), s: 'postflop', hint: 'Typically ~2-3' },
  ]
})

const byDepth = computed(() => {
  const base = scope.value === 'session' ? g.sessionRecords.value : g.records.value
  const styled = styleFilter.value === 'all' ? base : base.filter((x) => x.styleId === styleFilter.value)
  return DEPTH_BUCKETS.filter((b) => b.id !== 'all')
    .map((b) => ({ b, st: computeStats(filterByDepth(styled, b.id)) }))
    .filter((x) => x.st.hands > 0)
})

const prompt = computed(() => buildReviewPrompt(records.value, stats.value))
const copied = ref(false)
async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(prompt.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    window.prompt('Copy this review prompt:', prompt.value)
  }
}

const aiText = ref('')
const aiError = ref('')
const aiLoading = ref(false)
async function runReview() {
  aiLoading.value = true
  aiError.value = ''
  aiText.value = ''
  try {
    aiText.value = await askClaude(g.settings.apiKey, g.settings.apiModel, prompt.value)
  } catch (e) {
    aiError.value = e instanceof Error ? e.message : String(e)
  } finally {
    aiLoading.value = false
  }
}
</script>

<template>
  <div class="stats">
    <div class="toolbar">
      <select v-model="scope">
        <option value="all">All hands</option>
        <option value="session">This session</option>
      </select>
      <select v-model="styleFilter">
        <option value="all">Any opponent</option>
        <option v-for="s in STYLES" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <select v-model="formatFilter">
        <option value="all">Cash + tournament</option>
        <option value="cash">Cash only</option>
        <option value="match">Tournament only</option>
      </select>
      <select v-model="depthFilter">
        <option v-for="b in DEPTH_BUCKETS" :key="b.id" :value="b.id">{{ b.label }}</option>
      </select>
      <span class="muted">{{ stats.hands }} hands</span>
    </div>

    <p v-if="!stats.hands" class="card-panel muted">No hands yet - play some and your stats will show up here.</p>
    <template v-else>
      <div class="kpis">
        <div class="card-panel kpi">
          <div class="muted">Result</div>
          <div class="big" :class="stats.netBB >= 0 ? 'pos' : 'neg'">{{ sign(stats.netBB) }} bb</div>
        </div>
        <div class="card-panel kpi">
          <div class="muted">bb/100</div>
          <div class="big" :class="stats.bb100 >= 0 ? 'pos' : 'neg'">{{ sign(stats.bb100) }}</div>
          <div class="muted small">EV-adjusted {{ sign(stats.evBB100) }}</div>
        </div>
        <div class="card-panel kpi">
          <div class="muted">Showdown / non-showdown</div>
          <div class="mid"><span :class="stats.showdownBB >= 0 ? 'pos' : 'neg'">{{ sign(stats.showdownBB) }}</span> / <span :class="stats.nonShowdownBB >= 0 ? 'pos' : 'neg'">{{ sign(stats.nonShowdownBB) }}</span></div>
          <div class="muted small">bb</div>
        </div>
        <div class="card-panel kpi">
          <div class="muted">Coach-estimated EV loss</div>
          <div class="big neg">{{ f1(stats.evLossPer100) }}</div>
          <div class="muted small">bb/100</div>
        </div>
      </div>

      <div class="card-panel report">
        <h3>Coach report <span class="grade">{{ report.grade }}</span></h3>
        <p class="muted small">{{ report.gradeNote }}</p>
        <table class="tbl">
          <tbody>
            <tr v-for="b in report.benchmarks" :key="b.id" :title="b.meaning">
              <td>{{ b.label }}</td>
              <td class="n">{{ b.value === null ? '-' : b.value.toFixed(0) + '%' }}</td>
              <td class="muted small">target {{ b.lo }}-{{ b.hi }}%</td>
              <td class="small" :class="b.flag">{{ b.flag === 'ok' ? 'on target' : b.flag === 'n/a' ? 'few hands' : b.flag === 'low' ? 'too low' : 'too high' }}</td>
              <td class="muted small">{{ b.flag === 'ok' || b.flag === 'n/a' ? b.meaning : b.fix }}</td>
            </tr>
          </tbody>
        </table>
        <h4>Next session plan</h4>
        <ol class="small"><li v-for="(p, i) in report.plan" :key="i">{{ p }}</li></ol>
      </div>

      <div class="card-panel">
        <h3>Results over time</h3>
        <ResultChart :records="records" />
      </div>

      <div class="grid2">
        <div class="card-panel">
          <h3>Stats</h3>
          <table class="tbl">
            <tbody>
              <tr v-for="r in rows" :key="r.k">
                <td>{{ r.k }}</td>
                <td class="n">{{ r.v }}</td>
                <td class="muted small">{{ r.s }}</td>
                <td class="muted small">{{ r.hint }}</td>
              </tr>
            </tbody>
          </table>
          <p class="muted small">Reference ranges are rough heads-up regular guidelines, not hard rules.</p>
          <h3 class="mt">By position</h3>
          <table class="tbl">
            <tbody>
              <tr><td>Button (SB)</td><td class="n" :class="stats.btn.bb100 >= 0 ? 'pos' : 'neg'">{{ sign(stats.btn.bb100) }} bb/100</td><td class="muted small">{{ stats.btn.hands }} hands</td></tr>
              <tr><td>Big blind</td><td class="n" :class="stats.bbPos.bb100 >= 0 ? 'pos' : 'neg'">{{ sign(stats.bbPos.bb100) }} bb/100</td><td class="muted small">{{ stats.bbPos.hands }} hands</td></tr>
            </tbody>
          </table>
        </div>

        <div class="card-panel">
          <h3>Biggest leaks</h3>
          <p v-if="!stats.leaks.length" class="muted">No leaks flagged yet.</p>
          <article v-for="l in stats.leaks.slice(0, 6)" :key="l.tag" class="leak">
            <div class="leak-head">
              <strong>{{ leakTitle(l.tag) }}</strong>
              <span class="muted small">{{ l.count }}x<template v-if="l.evLossBB > 0"> - est. {{ l.evLossBB.toFixed(1) }}bb lost</template></span>
            </div>
            <p class="small">{{ LEAK_INFO[l.tag]?.fix }}</p>
          </article>
          <h3 class="mt">Decision quality</h3>
          <div class="verdicts">
            <span v-for="v in ['best', 'good', 'inaccuracy', 'mistake', 'blunder']" :key="v" class="chip" :class="'v-' + v">
              {{ v }} {{ stats.verdicts[v] ?? 0 }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="byDepth.length" class="card-panel">
        <h3>Results by stack depth</h3>
        <table class="tbl">
          <thead><tr><th></th><th class="n">Hands</th><th class="n">bb/100</th><th class="n">EV-adj.</th><th class="n">VPIP</th><th class="n">PFR</th><th class="n">EV loss/100</th></tr></thead>
          <tbody>
            <tr v-for="x in byDepth" :key="x.b.id">
              <td>{{ x.b.label }}</td>
              <td class="n">{{ x.st.hands }}</td>
              <td class="n" :class="x.st.bb100 >= 0 ? 'pos' : 'neg'">{{ sign(x.st.bb100) }}</td>
              <td class="n" :class="x.st.evBB100 >= 0 ? 'pos' : 'neg'">{{ sign(x.st.evBB100) }}</td>
              <td class="n">{{ pc(x.st.vpip) }}</td>
              <td class="n">{{ pc(x.st.pfr) }}</td>
              <td class="n">{{ f1(x.st.evLossPer100) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="muted small">Small samples swing wildly: under a few hundred hands, treat bb/100 as noise and look at EV loss and the leak list instead.</p>
      </div>

      <div class="card-panel">
        <h3>AI review</h3>
        <p class="muted small">
          Sends your stats and your worst-flagged hands to Claude for written coaching. Copy the prompt to paste into any
          chat, or add an Anthropic API key in Settings to run it from here.
        </p>
        <div class="toolbar">
          <button @click="copyPrompt">{{ copied ? 'Copied!' : 'Copy review prompt' }}</button>
          <button class="primary" :disabled="!g.settings.apiKey || aiLoading" @click="runReview">
            {{ aiLoading ? 'Reviewing...' : 'Ask Claude now' }}
          </button>
          <span v-if="!g.settings.apiKey" class="muted small">No API key set</span>
        </div>
        <p v-if="aiError" class="neg">{{ aiError }}</p>
        <pre v-if="aiText" class="ai">{{ aiText }}</pre>
      </div>
    </template>
  </div>
</template>

<style scoped>
.stats {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
}
.kpi .big {
  font-size: 28px;
  font-weight: 700;
}
.kpi .mid {
  font-size: 20px;
  font-weight: 700;
}
.grid2 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 16px;
}
h3 {
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin-bottom: 10px;
}
.mt {
  margin-top: 18px;
}
.tbl {
  width: 100%;
  border-collapse: collapse;
}
.tbl td {
  padding: 5px 6px;
  border-bottom: 1px solid var(--border);
}
.n {
  text-align: right;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.small {
  font-size: 12px;
}
.leak {
  border-bottom: 1px solid var(--border);
  padding: 8px 0;
}
.leak-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.leak p {
  margin: 4px 0 0;
  color: var(--text-2);
}
.verdicts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ai {
  white-space: pre-wrap;
  background: #0f151c;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  font-family: inherit;
  line-height: 1.55;
}
.grade { margin-left: 8px; padding: 0 10px; border-radius: 6px; background: var(--accent); color: #0b1620; }
.report .low, .report .high { color: #ff9d6c; }
.report .ok { color: #7fd99a; }
</style>
