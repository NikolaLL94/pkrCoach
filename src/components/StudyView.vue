<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { cardsToString } from '../engine/cards'
import { LEAK_INFO, computeStats } from '../engine/stats'
import { biggestLosses, focusProgress, sessionReview, summarizeHand, trendOf } from '../engine/study'
import { classify, sizingReading, sizingTells, villainStats } from '../engine/profile'
import { STYLES } from '../engine/styles'
import DecisionSteps from './DecisionSteps.vue'

const g = useGame()
const s = g.settings
const view = ref<'losses' | 'trend' | 'session' | 'focus' | 'opp'>('losses')
const oppStyle = ref('all')
const open = ref<string | null>(null)
const win = ref(200)
const fmtFilter = ref<'all' | 'cash' | 'match'>('all')
const byFmt = <T extends { gameMode: string }>(rs: T[]): T[] => (fmtFilter.value === 'all' ? rs : rs.filter((r) => r.gameMode === fmtFilter.value))
const allRecs = computed(() => byFmt(g.records.value))
const sessRecs = computed(() => byFmt(g.sessionRecords.value))
const goalPct = computed(() => (s.sessionGoalHands > 0 ? Math.min(100, Math.round((g.sessionRecords.value.length / s.sessionGoalHands) * 100)) : 0))

const oppRecs = computed(() => (oppStyle.value === 'all' ? allRecs.value : allRecs.value.filter((r) => r.styleId === oppStyle.value)))
const oppStats = computed(() => villainStats(oppRecs.value))
const oppProfile = computed(() => classify(oppStats.value))
const oppSizes = computed(() => sizingTells(oppRecs.value))
const oppSizeText = computed(() => sizingReading(oppSizes.value))
const freqRows = computed(() => {
  const o = oppStats.value
  return [
    ['Plays hands (VPIP)', o.vpip, 'HU regulars: about 70-85%'],
    ['Raises preflop (PFR)', o.pfr, 'HU regulars: about 55-75%'],
    ['Folds to your open', o.foldToOpen, 'Pure bluff breaks even at 57%'],
    ['3-bets your open', o.threeBet, 'Baseline about 13%'],
    ['C-bets the flop', o.cbet, 'Baseline about 60%'],
    ['Folds to your c-bet', o.foldToCbet, 'Half pot: bluff profits above 33%'],
    ['Folds to turn bets', o.foldToTurnBet, 'Half pot: above 33%'],
    ['Folds to river bets', o.foldToRiverBet, 'Half pot: above 33%'],
    ['Goes to showdown', o.wtsd, 'About 30-38% when seeing the flop'],
  ] as const
})
const losses = computed(() => biggestLosses(allRecs.value, 10))
const trend = computed(() => trendOf(allRecs.value, win.value))
const review = computed(() => sessionReview(sessRecs.value))
const top = computed(() => computeStats(allRecs.value).leaks[0] ?? null)
const focusTag = computed(() => s.focusLeak || top.value?.tag || '')
const progress = computed(() => focusProgress(allRecs.value, focusTag.value, s.focusSince || 0))

function setFocus(tag: string) {
  s.focusLeak = tag
  s.focusSince = tag ? Date.now() : 0
}
const sign = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1)
const fmt = (n: number | null) => (n === null ? '-' : n.toFixed(1))
const key = (l: { record: { id: string }; analysis: { actionIndex: number } }) => `${l.record.id}-${l.analysis.actionIndex}`
const label = (a: { options: { key: string; label: string }[] }, k: string) => a.options.find((o) => o.key === k)?.label ?? k
</script>

<template>
  <div class="study">
    <div class="modes">
      <button :class="{ on: view === 'losses' }" @click="view = 'losses'">Biggest losses</button>
      <button :class="{ on: view === 'trend' }" @click="view = 'trend'">Am I improving?</button>
      <button :class="{ on: view === 'session' }" @click="view = 'session'">Session review</button>
      <button :class="{ on: view === 'focus' }" @click="view = 'focus'">Focus leak</button>
      <button :class="{ on: view === 'opp' }" @click="view = 'opp'">Opponents</button>
      <select v-model="fmtFilter" aria-label="Format">
        <option value="all">Cash + tournament</option>
        <option value="cash">Cash only</option>
        <option value="match">Tournament only</option>
      </select>
    </div>

    <section v-if="view === 'losses'" class="card-panel">
      <h3>Your 10 costliest decisions</h3>
      <p class="muted small">Study these first: fixing the biggest few mistakes is worth more than anything else. Open one to walk through it with the PROFIT steps.</p>
      <p v-if="!losses.length" class="muted">No costly decisions yet. Play some hands first.</p>
      <article v-for="l in losses" :key="key(l)" class="loss">
        <button class="head" :aria-expanded="open === key(l)" @click="open = open === key(l) ? null : key(l)">
          <span class="neg">-{{ l.loss.toFixed(1) }}bb</span>
          <span class="sum">{{ summarizeHand(l.record) }}</span>
          <span class="muted small">{{ l.analysis.street }} · {{ cardsToString(l.analysis.hole) }}<template v-if="l.analysis.board.length"> | {{ cardsToString(l.analysis.board) }}</template></span>
        </button>
        <div class="line">You chose <b>{{ label(l.analysis, l.analysis.chosenKey) }}</b>, best was <b>{{ label(l.analysis, l.analysis.recommendedKey) }}</b>.</div>
        <ul v-if="l.analysis.details.length" class="notes"><li v-for="(d, i) in l.analysis.details" :key="i">{{ d }}</li></ul>
        <DecisionSteps v-if="open === key(l)" :analysis="l.analysis" />
      </article>
    </section>

    <section v-else-if="view === 'trend'" class="card-panel">
      <h3>Last {{ trend.window || win }} hands vs the {{ trend.window || win }} before</h3>
      <label class="small muted">Window
        <select v-model.number="win"><option :value="50">50 hands</option><option :value="100">100 hands</option><option :value="200">200 hands</option><option :value="500">500 hands</option></select>
      </label>
      <p v-if="!trend.enough" class="muted">You need at least 60 saved hands (two windows of 30) to compare.</p>
      <table v-else class="tbl">
        <thead><tr><th></th><th>Now</th><th>Before</th><th>Change</th></tr></thead>
        <tbody>
          <tr v-for="r in trend.rows" :key="r.label">
            <td>{{ r.label }}</td>
            <td class="n">{{ fmt(r.now) }}</td>
            <td class="n muted">{{ fmt(r.before) }}</td>
            <td class="n" :class="r.better === true ? 'up' : r.better === false ? 'down' : ''">{{ r.delta === null ? '-' : sign(r.delta) }}<template v-if="r.better === true"> ▲</template><template v-else-if="r.better === false"> ▼</template></td>
          </tr>
        </tbody>
      </table>
      <p class="muted small">Win rate is noisy over a few hundred hands. Trust the "EV lost to mistakes" line more: it measures decisions, not luck.</p>
    </section>

    <section v-else-if="view === 'session'" class="card-panel">
      <h3>This session</h3>
      <label class="small">Goal (hands)
        <input v-model.number="s.sessionGoalHands" type="number" min="0" step="10" style="width: 80px" />
      </label>
      <div v-if="s.sessionGoalHands > 0" class="goalbar"><div :style="{ width: goalPct + '%' }" /></div>
      <p v-if="s.sessionGoalHands > 0" class="muted small">{{ g.sessionRecords.value.length }} / {{ s.sessionGoalHands }} hands ({{ goalPct }}%)</p>
      <p v-if="!review.hands" class="muted">No hands this session yet.</p>
      <template v-else>
        <ul class="facts">
          <li>{{ review.hands }} hands, result <b>{{ sign(review.netBB) }}bb</b>, estimated {{ review.evLossBB.toFixed(1) }}bb lost to mistakes.</li>
          <li>Decisions: <span v-for="(n, v) in review.verdicts" :key="v" class="vd">{{ n }} {{ v }}</span></li>
          <li v-if="review.topTags.length">Most frequent leaks: <span v-for="t in review.topTags" :key="t.tag" class="vd">{{ t.title }} ({{ t.count }})</span></li>
          <li v-if="review.worst">Costliest decision: {{ summarizeHand(review.worst.record) }}, -{{ review.worst.loss.toFixed(1) }}bb (open it under Biggest losses).</li>
          <li v-if="progress && s.focusLeak">Focus "{{ progress.title }}": {{ progress.verdict }}</li>
        </ul>
        <p class="small">Next session: pick the top leak above as your focus, tick the 10-point checklist before those decisions, and run a few minutes of Quiz on Know by heart.</p>
      </template>
    </section>

    <section v-else-if="view === 'opp'" class="card-panel">
      <h3>Opponent profile</h3>
      <label class="small">Opponent
        <select v-model="oppStyle">
          <option value="all">All opponents</option>
          <option v-for="st in STYLES" :key="st.id" :value="st.id">{{ st.name }}</option>
        </select>
      </label>
      <p class="small"><b>{{ oppProfile.label }}</b> <span class="muted">(confidence: {{ oppProfile.confidence }}, {{ oppStats.hands }} hands)</span></p>
      <p v-for="(r, i) in oppProfile.reasons" :key="i" class="muted small">{{ r }}</p>
      <table class="tbl">
        <thead><tr><th>What he does</th><th>Frequency</th><th>Sample</th><th>Reference</th></tr></thead>
        <tbody>
          <tr v-for="r in freqRows" :key="r[0]">
            <td>{{ r[0] }}</td>
            <td class="n">{{ r[1].pct === null ? '-' : r[1].pct.toFixed(0) + '%' }}</td>
            <td class="n muted">{{ r[1].n }}/{{ r[1].d }}</td>
            <td class="muted small">{{ r[2] }}</td>
          </tr>
          <tr><td>Aggression factor</td><td class="n">{{ oppStats.af === null ? '-' : oppStats.af.toFixed(1) }}</td><td></td><td class="muted small">Bets and raises per call after the flop</td></tr>
        </tbody>
      </table>
      <h4>How to exploit him</h4>
      <ul class="small"><li v-for="(e, i) in oppProfile.exploits" :key="i">{{ e }}</li></ul>
      <h4>Bet-size tells (showdown hands only)</h4>
      <ul class="small"><li v-for="(t, i) in oppSizeText" :key="i">{{ t }}</li></ul>
    </section>

    <section v-else class="card-panel">
      <h3>Choose what to work on</h3>
      <p class="muted small">The coach shows this as a reminder at the table and measures whether the leak gets rarer.</p>
      <label class="small">Focus
        <select :value="s.focusLeak" @change="setFocus(($event.target as HTMLSelectElement).value)">
          <option value="">Automatic: my most expensive leak{{ top ? ' (' + (LEAK_INFO[top.tag]?.title ?? top.tag) + ')' : '' }}</option>
          <option v-for="(info, tag) in LEAK_INFO" :key="tag" :value="tag">{{ info.title }}</option>
        </select>
      </label>
      <div v-if="focusTag" class="focusbox">
        <b>{{ LEAK_INFO[focusTag]?.title ?? focusTag }}</b>
        <p class="small">{{ LEAK_INFO[focusTag]?.fix }}</p>
        <p v-if="progress" class="small">
          Rate per 100 hands: before {{ fmt(progress.before) }} → since focus {{ fmt(progress.after) }}
          ({{ progress.handsBefore }} / {{ progress.handsAfter }} hands). {{ progress.verdict }}
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.study { display: flex; flex-direction: column; gap: 14px; max-width: 980px; }
.loss { border-top: 1px solid var(--border); padding: 10px 0; display: flex; flex-direction: column; gap: 4px; }
.head { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; background: none; border: 0; padding: 0; text-align: left; color: inherit; cursor: pointer; }
.neg { color: #ff8a7a; font-weight: 700; }
.sum { font-weight: 600; }
.line, .notes { font-size: 13px; margin: 0; }
.notes { padding-left: 18px; color: var(--text-2); }
.facts li { margin: 5px 0; }
.vd { margin-right: 10px; }
.up { color: #7fd99a; }
.down { color: #ff9d6c; }
.focusbox { margin-top: 10px; padding: 10px; border: 1px solid var(--border); border-radius: 8px; }
.goalbar { height: 6px; background: var(--border); border-radius: 3px; overflow: hidden; margin: 6px 0; }
.goalbar div { height: 100%; background: var(--accent); }
</style>
