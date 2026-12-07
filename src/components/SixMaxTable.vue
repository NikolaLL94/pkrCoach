<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useGame } from '../composables/useGame'
import { useProgress } from '../composables/useProgress'
import type { Analysis } from '../engine/coach'
import { analyzeTable } from '../engine/tableCoach'
import { cardsToString } from '../engine/cards'
import { getStyle } from '../engine/styles'
import { applyTable, legalTable, newTableHand, potOf, seatPos } from '../engine/table'
import type { TAction, TState } from '../engine/table'
import { botAction } from '../engine/tableBot'
import { buildTableReport } from '../engine/tableReport'
import type { SessionHand, TableReport } from '../engine/tableReport'
import type { LegalActions } from '../engine/game'
import ActionBar from './ActionBar.vue'
import TableCoachPanel from './TableCoachPanel.vue'
import FindingsList from './FindingsList.vue'
import PlayingCard from './PlayingCard.vue'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const rng = () => Math.random()
const SB = 50
const BB = 100

const phase = ref<'setup' | 'play' | 'report'>('setup')
const size = ref(6)
const depth = ref(100)
const lineup = ref<'micro' | 'regs' | 'fish'>('micro')
const fast = ref(false)
const state = ref<TState | null>(null)
const hands = ref<SessionHand[]>([])
const styleIds = ref<string[]>([])
const names = ref<string[]>([])
const report = ref<TableReport | null>(null)
const startButton = ref(0)
const hint = ref<Analysis | null>(null)
const analyses = ref<Analysis[]>([])
const autoHints = useGame().settings
const progress = useProgress()
let timer: ReturnType<typeof setTimeout> | null = null

const POOLS: Record<string, string[]> = {
  micro: ['station', 'rec', 'nit', 'reg', 'maniac', 'lag', 'station', 'rec'],
  regs: ['reg', 'lag', 'nit', 'reg'],
  fish: ['station', 'rec', 'maniac', 'station', 'rec'],
}
const LINEUPS: { id: 'micro' | 'regs' | 'fish'; name: string; blurb: string }[] = [
  { id: 'micro', name: 'Micro-stakes mix', blurb: 'A realistic blend: calling stations, weak-tight players, a nit, a reg and some aggressive players.' },
  { id: 'regs', name: 'Tough regulars', blurb: 'Mostly solid, aggressive players. Hard to exploit.' },
  { id: 'fish', name: 'Soft table', blurb: 'Loose, passive and wild players. Value bet a lot.' },
]

function start() {
  const pool = [...POOLS[lineup.value]!]
  const picks: string[] = []
  for (let i = 0; i < size.value - 1; i++) picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0] ?? 'reg')
  styleIds.value = ['', ...picks]
  const seen: Record<string, number> = {}
  names.value = ['Hero', ...picks.map((id) => { const nm = getStyle(id).name; seen[nm] = (seen[nm] ?? 0) + 1; return seen[nm]! > 1 ? `${nm} ${seen[nm]}` : nm })]
  hands.value = []
  report.value = null
  startButton.value = Math.floor(rng() * size.value)
  phase.value = 'play'
  deal()
}

function deal() {
  const n = size.value
  const s = newTableHand({ id: Date.now() % 1_000_000_000 + hands.value.length, button: (startButton.value + hands.value.length) % n, stacks: Array(n).fill(depth.value * BB), sb: SB, bb: BB, rng, names: names.value })
  state.value = s
  hint.value = null
  analyses.value = []
  schedule()
}

function schedule() {
  if (timer) clearTimeout(timer)
  const s = state.value
  if (!s || s.finished || s.toAct === null || s.toAct === 0) { if (s?.finished) record(); return }
  timer = setTimeout(() => {
    const cur = state.value
    if (!cur || cur.finished || cur.toAct === null || cur.toAct === 0) return
    state.value = applyTable(cur, botAction(cur, cur.toAct, getStyle(styleIds.value[cur.toAct]!), rng))
    schedule()
  }, fast.value ? 80 : 450 + Math.random() * 450)
}

let recorded = -1
function record() {
  const s = state.value
  if (!s?.finished || recorded === s.id) return
  recorded = s.id
  hands.value = [...hands.value, { state: s, hero: 0, analyses: analyses.value }]
}

function act(a: TAction) {
  const s = state.value
  if (!s || s.finished || s.toAct !== 0) return
  try { const an = analyzeTable(s, a, rng, { styleIds: styleIds.value }); analyses.value = [...analyses.value, an]; progress.award('decision', an.verdict) } catch { /* coaching must never block play */ }
  hint.value = null
  state.value = applyTable(s, a)
  schedule()
}
function getHint() {
  const st = state.value
  if (!st || st.finished || st.toAct !== 0) return
  try { hint.value = analyzeTable(st, null, rng, { styleIds: styleIds.value }) } catch { hint.value = null }
}
watch(() => [state.value?.toAct, state.value?.actions.length, state.value?.id], () => {
  const st = state.value
  if (st && !st.finished && st.toAct === 0 && autoHints.hints) getHint()
})
const next = () => deal()
function end() {
  if (timer) clearTimeout(timer)
  if (state.value?.finished) record()
  else if (state.value) { /* an unfinished hand is not analysed */ }
  report.value = buildTableReport(hands.value)
  phase.value = 'report'
}
function again() { phase.value = 'setup'; state.value = null }
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })

// ------------------------------------------------------------------ view helpers
const s = computed(() => state.value)
const legal = computed(() => (s.value && s.value.toAct === 0 ? legalTable(s.value) : null))
const f = (chips: number) => { const v = chips / BB; return Number.isInteger(v) ? String(v) : v.toFixed(1) }
const potNow = computed(() => (s.value ? potOf(s.value) : 0))
const need = computed(() => {
  const la = legal.value
  if (!la || !la.canCall) return null
  return Math.round((la.callAmount / (la.pot + la.callAmount)) * 100)
})
function place(k: number, n: number): Record<string, string> {
  const th = (2 * Math.PI * k) / n
  return { left: `${50 - 41 * Math.sin(th)}%`, top: `${50 + 41 * Math.cos(th)}%` }
}
const seats = computed(() => {
  const st = s.value
  if (!st) return []
  return st.players.map((p) => {
    const k = p.seat
    const showCards = p.seat === 0 || (st.finished && st.result!.showdown.includes(p.seat))
    return {
      p, k, pos: seatPos(st, p.seat), style: place(k, st.n), isBtn: st.button === p.seat, turn: st.toAct === p.seat,
      show: showCards, live: !p.folded, win: st.finished ? st.result!.net[p.seat]! : null, hand: st.finished ? st.result!.handNames[p.seat] : undefined,
    }
  })
})
const feed = computed(() => {
  const st = s.value
  if (!st) return []
  return st.actions.slice(-10).map((a) => {
    const nm = st.players[a.seat]!.name
    const t = a.type === 'raise' ? (a.to === st.players[a.seat]!.startStack ? `is all-in for ${f(a.to)}` : `raises to ${f(a.to)}`) : a.type === 'call' ? `calls ${f(a.amount)}` : a.type
    return `${a.street === 'preflop' ? '' : a.street + ': '}${nm} ${t}`
  })
})
const banner = computed(() => {
  const st = s.value
  if (!st?.finished) return ''
  const r = st.result!
  const winners = st.players.filter((p) => r.payouts[p.seat]! > 0).map((p) => `${p.name} wins ${f(r.payouts[p.seat]!)}bb${r.handNames[p.seat] && r.showdown.length ? ` (${r.handNames[p.seat]})` : ''}`)
  const me = r.net[0]!
  return `${winners.join(', ')}. You ${me >= 0 ? 'won' : 'lost'} ${f(Math.abs(me))}bb.`
})
const total = computed(() => hands.value.reduce((t, h) => t + h.state.result!.net[0]!, 0) / BB)
const kpi = (n: number) => (Math.round(n * 10) / 10).toString()
</script>

<template>
  <div class="six">
    <!-- ============================================================ SETUP -->
    <section v-if="phase === 'setup'" class="card-panel setup">
      <h2>6-max table</h2>
      <p class="muted">Play against bots with different styles. At the end, press <b>End and analyse</b> for a report on your results, stats and biggest leaks, the same way as online play.</p>
      <div class="row">
        <label class="field">Table size
          <select v-model.number="size"><option v-for="n in [6, 5, 4, 3]" :key="n" :value="n">{{ n }} players</option></select>
        </label>
        <label class="field">Stacks
          <select v-model.number="depth"><option v-for="d in [30, 50, 75, 100, 150, 200]" :key="d" :value="d">{{ d }} big blinds</option></select>
        </label>
        <label class="field">Opponents
          <select v-model="lineup"><option v-for="l in LINEUPS" :key="l.id" :value="l.id">{{ l.name }}</option></select>
        </label>
      </div>
      <p class="small muted">{{ LINEUPS.find((l) => l.id === lineup)?.blurb }} Blinds 0.5 / 1. Stacks reset to the chosen depth every hand and your seat moves around the table.</p>
      <button class="primary" @click="start">Sit down</button>
      <p class="small muted">Prefer heads-up? Use the <a href="#" @click.prevent="emit('go', 'table')">HU table</a>, which also coaches you live.</p>
    </section>

    <!-- ============================================================ PLAY -->
    <div v-else-if="phase === 'play' && s" class="playwrap">
    <div class="playmain">
      <div class="top">
        <span class="muted small">Hand {{ hands.length + (s.finished ? 0 : 1) }} · session {{ kpi(total) }}bb</span>
        <label class="small chk"><input v-model="fast" type="checkbox" /> Fast bots</label>
        <button class="small-btn" :disabled="!hands.length && !s.finished" @click="end">End and analyse</button>
      </div>
      <div class="felt">
        <div class="center">
          <div class="board"><PlayingCard v-for="i in 5" :key="i" :card="s.board[i - 1] ?? null" :face-down="false" small /></div>
          <div class="pot">Pot {{ f(potNow) }}bb</div>
        </div>
        <div v-for="x in seats" :key="x.p.seat" class="seat" :class="{ turn: x.turn, folded: !x.live, me: x.p.seat === 0, sd: x.show }" :style="x.style">
          <div class="cards">
            <template v-if="x.live || s.finished">
              <PlayingCard v-if="x.show" :card="x.p.hole[0]" small /><PlayingCard v-if="x.show" :card="x.p.hole[1]" small />
              <PlayingCard v-if="!x.show && x.live" face-down small /><PlayingCard v-if="!x.show && x.live" face-down small />
            </template>
          </div>
          <div class="nm">{{ x.p.name }} <span class="pos">{{ x.pos }}</span><i v-if="x.isBtn" class="btn" title="Dealer">D</i></div>
          <div class="stk">{{ f(x.p.stack) }}bb <span v-if="x.win !== null && x.win !== 0" :class="x.win > 0 ? 'pos-n' : 'neg-n'">{{ x.win > 0 ? '+' : '' }}{{ f(x.win) }}</span></div>
          <div v-if="x.p.bet" class="bet">{{ f(x.p.bet) }}</div>
          <div v-if="x.hand && x.live" class="hn">{{ x.hand }}</div>
        </div>
      </div>

      <div class="controls">
        <template v-if="s.finished">
          <p class="banner" role="status">{{ banner }}</p>
          <button class="primary" @click="next">Next hand</button>
        </template>
        <template v-else-if="legal">
          <p class="small muted price"><template v-if="need !== null">Call {{ f(legal.callAmount) }} to win {{ f(legal.pot + legal.callAmount) }}: you need about <b>{{ need }}%</b> equity.</template><template v-else>Nobody has bet. Your options: check or bet.</template></p>
          <ActionBar :legal="legal as unknown as LegalActions" :bb="BB" :street="s.street" :current-bet="s.currentBet" :hero-bet="s.players[0]!.bet" @act="act" />
        </template>
        <p v-else class="muted">Waiting for {{ s.toAct !== null ? s.players[s.toAct]!.name : '' }}…</p>
        <div class="feed small muted"><div v-for="(l, i) in feed" :key="i">{{ l }}</div></div>
        <p v-if="s.players[0]!.hole" class="small muted">Your hand: <b>{{ cardsToString(s.players[0]!.hole) }}</b> · you are {{ seatPos(s, 0) }}</p>
      </div>
    </div>
    <TableCoachPanel :hint="hint" :analyses="analyses" :can-hint="!!legal" @hint="getHint" />
    </div>

    <!-- ============================================================ REPORT -->
    <template v-else-if="phase === 'report' && report">
      <section class="card-panel">
        <h2>Session report</h2>
        <p v-if="report.hands === 0" class="muted">Play at least one full hand first.</p>
        <template v-else>
          <div class="kpis">
            <div class="kpi"><b>{{ report.hands }}</b><span>Hands</span></div>
            <div class="kpi"><b>{{ report.resultBB > 0 ? '+' : '' }}{{ report.resultBB }}</b><span>Result (bb)</span></div>
            <div class="kpi"><b>{{ report.bb100 > 0 ? '+' : '' }}{{ report.bb100 }}</b><span>bb per 100 hands</span></div>
            <div class="kpi"><b>{{ report.stats.vpip }} / {{ report.stats.pfr }}</b><span>Played / raised %</span></div>
          </div>
          <p class="small muted">Results swing a lot over a small number of hands, so judge your decisions, not the total. A typical winning player at micro stakes plays about 20 to 25% of hands and raises about 16 to 20%.</p>
          <table class="t"><thead><tr><th>3-bet</th><th>C-bet (flop)</th><th>Went to showdown</th><th>Won at showdown</th></tr></thead>
            <tbody><tr><td>{{ report.stats.threeBet }}%</td><td>{{ report.stats.cbet }}%</td><td>{{ report.stats.wtsd }}%</td><td>{{ report.stats.wsd }}%</td></tr></tbody></table>
        </template>
      </section>
      <template v-if="report.hands">
        <section class="card-panel">
          <h3>By position</h3>
          <table class="t"><thead><tr><th>Seat</th><th>Hands</th><th>Result (bb)</th></tr></thead>
            <tbody><tr v-for="r in report.byPos" :key="r.pos"><td>{{ r.pos }}</td><td>{{ r.hands }}</td><td :class="r.bb >= 0 ? 'pos-n' : 'neg-n'">{{ r.bb > 0 ? '+' : '' }}{{ r.bb }}</td></tr></tbody></table>
        </section>
        <section v-if="report.coach" class="card-panel">
          <h3>Coach summary</h3>
          <div class="kpis">
            <div class="kpi"><b>{{ report.coach.accuracy }}%</b><span>Decisions without a mistake</span></div>
            <div class="kpi"><b>{{ report.coach.decisions }}</b><span>Decisions reviewed</span></div>
            <div class="kpi"><b>-{{ report.coach.evLostBB }}bb</b><span>Estimated EV lost</span></div>
            <div class="kpi"><b>-{{ report.coach.evLostPer100 }}</b><span>EV lost per 100 hands</span></div>
          </div>
          <p class="small muted">{{ ['best', 'good', 'inaccuracy', 'mistake', 'blunder'].filter((v) => report!.coach!.counts[v]).map((v) => `${report!.coach!.counts[v]} ${v}`).join(' · ') }}</p>
          <ul v-if="report.coach.worst.length" class="plain"><li v-for="(w, i) in report.coach.worst" :key="i"><b>{{ w.cards }}</b> {{ w.street }}: chose {{ w.chosen }}, best was {{ w.best }} <span class="neg-n">-{{ w.loss }}bb</span> <span class="muted small">({{ w.verdict }})</span></li></ul>
          <p class="small muted">EV lost is an estimate from the coach model, not a measured result.</p>
        </section>
        <section v-if="report.biggestLosses.length" class="card-panel">
          <h3>Biggest losing hands</h3>
          <ul class="plain"><li v-for="l in report.biggestLosses" :key="l.id"><b>{{ l.cards }}</b> <span class="neg-n">{{ l.bb }}bb</span> <span class="muted small">{{ l.note }}<template v-if="l.board"> · board {{ l.board }}</template></span></li></ul>
        </section>
        <FindingsList :findings="report.findings" :strengths="report.strengths" @go="(t) => emit('go', t)" />
        <p class="small muted">The checks cover preflop decisions (seat ranges, pot odds, shoves) and a few postflop patterns. They are rules of thumb, not solver output.</p>
      </template>
      <div class="row"><button class="primary" @click="again">Play again</button><button @click="emit('go', 'ranges')">Practise ranges</button></div>
    </template>
  </div>
</template>

<style scoped>
.six { display: grid; gap: 14px; max-width: 1280px; margin: 0 auto; }
.playwrap { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 14px; align-items: start; }
.playmain { display: grid; gap: 14px; min-width: 0; }
@media (max-width: 980px) { .playwrap { grid-template-columns: 1fr; } }
.setup { display: grid; gap: 12px; justify-items: start; }
.row { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
.field { display: grid; gap: 4px; font-size: 13px; color: var(--muted); }
.top { display: flex; gap: 14px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.chk { display: flex; gap: 6px; align-items: center; }
.small-btn { padding: 5px 12px; font-size: 13px; }
.felt { position: relative; width: 100%; aspect-ratio: 16 / 10; min-height: 360px; border-radius: 999px / 50%; background: radial-gradient(ellipse at center, var(--felt-1) 0%, var(--felt-2) 100%); border: 6px solid rgba(0, 0, 0, 0.25); box-sizing: border-box; }
.center { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid; gap: 8px; justify-items: center; }
.board { display: flex; gap: 4px; }
.pot { color: #fff; font-weight: 600; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); font-size: 14px; }
.seat { position: absolute; transform: translate(-50%, -50%); display: grid; gap: 2px; justify-items: center; background: rgba(10, 18, 28, 0.82); color: #e6edf5; border: 2px solid transparent; border-radius: 12px; padding: 6px 10px; min-width: 96px; font-size: 12px; }
.seat.turn { border-color: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.3); }
.seat.folded { opacity: 0.45; }
.seat.me { background: rgba(16, 36, 60, 0.92); }
.seat .cards { display: flex; gap: 2px; min-height: 40px; }
.nm { font-weight: 600; display: flex; gap: 6px; align-items: center; }
.pos { font-size: 10px; opacity: 0.75; border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 999px; padding: 0 6px; }
.btn { font-style: normal; background: #fff; color: #111; border-radius: 50%; width: 16px; height: 16px; display: grid; place-items: center; font-size: 10px; font-weight: 700; }
.stk { font-variant-numeric: tabular-nums; }
.bet { position: absolute; bottom: -14px; background: #f59e0b; color: #1b1300; border-radius: 999px; padding: 0 8px; font-weight: 700; font-size: 11px; }
.hn { font-size: 10px; color: #fcd34d; }
.pos-n { color: #22c55e; } .neg-n { color: #ef4444; }
.controls { display: grid; gap: 10px; justify-items: center; }
.banner { margin: 0; font-weight: 600; text-align: center; }
.price { margin: 0; }
.feed { width: 100%; max-width: 520px; display: grid; gap: 2px; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 8px; }
.kpi { display: grid; gap: 4px; } .kpi b { font-size: 26px; }
.t { width: 100%; border-collapse: collapse; font-size: 14px; }
.t th, .t td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--border); }
.t th { font-size: 11px; text-transform: uppercase; color: var(--muted); }
.plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
@media (max-width: 640px) {
  .felt { aspect-ratio: auto; height: 520px; border-radius: 120px / 50%; }
  .seat { min-width: 74px; padding: 4px 6px; font-size: 11px; }
  .seat .cards { min-height: 32px; }
  .seat:not(.me):not(.sd) .cards { display: none; }
}
</style>
