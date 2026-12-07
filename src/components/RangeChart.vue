<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BASELINE, SPOTS, adjustmentsVs, cheatSheet, chartFor, describeTop, percentileRuler, rangeText } from '../engine/rangeCharts'
import type { ActionKey, ChartCell, SpotId } from '../engine/rangeCharts'
import { STYLES, getStyle } from '../engine/styles'

const props = defineProps<{ defaultStyleId: string; heroClass?: string | null }>()

const sheet = cheatSheet()
const BASE_ID = 'baseline'
const styleId = ref(props.defaultStyleId)
const spot = ref<SpotId>('btn-open')
const depth = ref(10)
const viewMode = ref<'actions' | 'strength'>('actions')
const showNumbers = ref(false)
const topPct = ref(70)
const ruler = percentileRuler(10)
const top = computed(() => describeTop(topPct.value))
watch(
  () => props.defaultStyleId,
  (id) => (styleId.value = id),
)

const style = computed(() => (styleId.value === BASE_ID ? BASELINE : getStyle(styleId.value)))
const adjustments = computed(() => (styleId.value === BASE_ID ? [] : adjustmentsVs(style.value)))
const spotInfo = computed(() => SPOTS.find((s) => s.id === spot.value)!)
const chart = computed(() => chartFor(style.value, spot.value, depth.value))

const foldPct = computed(() => Math.max(0, 100 - chart.value.pct.raise - chart.value.pct.call - chart.value.pct.limp))
const actionRows = computed(() => {
  const rows = chart.value.bands.map((b) => ({
    key: b.key as string, label: b.label, pct: chart.value.pct[b.key], text: rangeText(chart.value, b.key), color: COLORS[b.key], weakest: chart.value.cutoff[b.key] ?? '',
  }))
  rows.push({ key: 'fold', label: 'Fold', pct: foldPct.value, text: 'Everything else', color: '#475569', weakest: '' })
  return rows
})
const SPOT_HELP: Record<string, string> = {
  'btn-open': 'Heads-up the button acts first and should raise almost everything.',
  'bb-vs-open': 'The closest thing to a "cold call" heads-up: calling a raise when you only have the big blind invested. Defend wide; 3-bet the top and a few bluffs.',
  'btn-vs-3bet': 'You opened and he re-raised. 4-bet the top, call with the next slice, fold the rest.',
  'bb-vs-4bet': 'You 3-bet and he 4-bet. Only the top 5-bets, a middle slice calls, and the weakest of your 3-bets fold.',
  'short-push': 'At 10-20bb the choice is shove or fold.',
  'short-call': 'Calling a shove only needs the equity for the price; wider as the stack shrinks.',
}

const COLORS: Record<ActionKey, string> = { raise: '#f97316', call: '#22c55e', limp: '#3b82f6' }
const FOLD = '#18212c'

function bg(c: ChartCell): string {
  if (viewMode.value === 'strength') {
    // darker = stronger. 10 steps so each band is one tenth of all hands.
    const decile = Math.min(9, Math.floor(c.startPct / 10))
    return `hsl(212 ${70 - decile * 3}% ${62 - decile * 5.2}%)`
  }
  const a = c.raise * 100
  const b = a + c.call * 100
  const l = b + c.limp * 100
  return `linear-gradient(90deg, ${COLORS.raise} 0 ${a}%, ${COLORS.call} ${a}% ${b}%, ${COLORS.limp} ${b}% ${l}%, ${FOLD} ${l}% 100%)`
}
const inRange = (c: ChartCell) => (viewMode.value === 'strength' ? true : c.raise + c.call + c.limp > 0)
const inTop = (c: ChartCell) => c.startPct < topPct.value
const fmtPct = (x: number) => (x < 10 ? x.toFixed(1) : x.toFixed(0))
const title = (c: ChartCell) => {
  const parts: string[] = []
  if (c.raise > 0) parts.push(`${chart.value.bands.find((b) => b.key === 'raise')?.label} ${Math.round(c.raise * 100)}%`)
  if (c.call > 0) parts.push(`${chart.value.bands.find((b) => b.key === 'call')?.label} ${Math.round(c.call * 100)}%`)
  if (c.limp > 0) parts.push(`Limp ${Math.round(c.limp * 100)}%`)
  const rank = `top ${fmtPct(c.endPct)}% of all hands (this hand and everything stronger)`
  return `${c.cls}: ${parts.length ? parts.join(', ') : 'fold'} - ${rank}`
}
</script>

<template>
  <section class="ranges card-panel">
    <div class="cheat">
      <div class="cheat-title">Your numbers to remember <span class="muted">(open - defend - 3-bet - 4-bet)</span></div>
      <div class="mnemonic">{{ sheet.mnemonic }}</div>
      <div class="cheat-grid">
        <div v-for="it in sheet.items" :key="it.key" class="cheat-item">
          <div class="big">{{ it.value }}%</div>
          <div class="ttl">{{ it.title }}</div>
          <div class="muted dt">{{ it.detail }}</div>
        </div>
      </div>
      <p class="muted dt">
        Short stacks (10-20bb): {{ sheet.shortRule }}
        Reference: <span v-for="r in sheet.shortTable" :key="r.bb" class="sh">{{ r.bb }}bb shove {{ r.push }}% / call {{ r.call }}%</span>
      </p>
    </div>

    <div class="head">
      <label>
        <span class="muted">Player type</span>
        <select v-model="styleId">
          <option :value="BASE_ID">Recommended baseline (you)</option>
          <option v-for="s in STYLES" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>
      <label>
        <span class="muted">Spot</span>
        <select v-model="spot">
          <option v-for="s in SPOTS" :key="s.id" :value="s.id">{{ s.label }}</option>
        </select>
      </label>
      <label v-if="spotInfo.short">
        <span class="muted">Stack</span>
        <select v-model.number="depth">
          <option v-for="d in [3, 5, 7, 8, 10, 12, 15, 20]" :key="d" :value="d">{{ d }} bb</option>
        </select>
      </label>
    </div>

    <p class="blurb"><strong>{{ style.name }}</strong> - {{ style.blurb }}</p>

    <div class="rc-modes">
      <div class="seg">
        <button :class="{ on: viewMode === 'actions' }" @click="viewMode = 'actions'">What they do</button>
        <button :class="{ on: viewMode === 'strength' }" @click="viewMode = 'strength'">Hand strength (percentile)</button>
      </div>
      <label class="chk"><input type="checkbox" v-model="showNumbers" /> Show "top %" in every cell</label>
    </div>

    <div class="legend" v-if="viewMode === 'actions'">
      <span v-for="b in chart.bands" :key="b.key" class="lg">
        <i :style="{ background: COLORS[b.key] }"></i>{{ b.label }} <b>{{ chart.pct[b.key].toFixed(0) }}%</b>
      </span>
      <span class="lg"><i :style="{ background: FOLD, border: '1px solid #334155' }"></i>Fold</span>
      <span v-if="heroClass" class="lg you"><i class="ring"></i>Your hand: {{ heroClass }}</span>
    </div>
    <div class="legend" v-else>
      <span class="lg decile-bar"><i v-for="d in 10" :key="d" :style="{ background: `hsl(212 ${70 - (d - 1) * 3}% ${62 - (d - 1) * 5.2}%)` }"></i></span>
      <span class="muted">strongest 10% → weakest 10% of all hands</span>
      <span v-if="heroClass" class="lg you"><i class="ring"></i>Your hand: {{ heroClass }}</span>
    </div>

    <div class="slider-row">
      <label>
        Highlight the top <b>{{ topPct }}%</b> of hands
        <input type="range" min="5" max="100" step="5" v-model.number="topPct" />
      </label>
      <div class="slider-out">
        Top {{ topPct }}% = about <b>{{ top.combos }}</b> of 1,326 combos, down to <b>{{ top.boundary }}</b>.
        <div class="muted dt">Pairs: {{ top.pairs }}</div>
        <div class="muted dt">Suited: {{ top.suited }}</div>
        <div class="muted dt">Offsuit: {{ top.offsuit }}</div>
      </div>
    </div>

    <div class="grid" role="table" aria-label="Preflop range chart">
      <template v-for="row in chart.rows" :key="row[0]!.cls">
        <div
          v-for="c in row"
          :key="c.cls"
          class="cell"
          :class="{ out: !inRange(c), mine: c.cls === heroClass, cut: inTop(c) }"
          :style="{ background: bg(c) }"
          :title="title(c)"
        >
          <span>{{ c.cls }}</span>
          <small v-if="showNumbers">{{ fmtPct(c.endPct) }}</small>
        </div>
      </template>
    </div>
    <div class="actions-list">
      <p class="muted small">{{ SPOT_HELP[spot] }}</p>
      <div v-for="r in actionRows" :key="r.key" class="arow">
        <span class="dot" :style="{ background: r.color }" />
        <span class="alabel"><b>{{ r.label }}</b> {{ r.pct < 10 ? r.pct.toFixed(1) : r.pct.toFixed(0) }}%</span>
        <span class="atext">{{ r.text }}<template v-if="r.weakest && r.key !== 'fold'"> <span class="muted">(weakest: {{ r.weakest }})</span></template></span>
      </div>
    </div>
    <p class="note muted">
      Pairs on the diagonal, suited hands above it, offsuit below. {{ chart.note }} Percentages are of all starting hands.
      The yellow dots mark the hands inside the top {{ topPct }}%. A cell's "top %" is the share of all hands that are that hand or stronger.
    </p>

    <table class="ruler">
      <caption>What "x% of hands" means</caption>
      <thead><tr><th>Range</th><th>Down to</th><th>Combos</th></tr></thead>
      <tbody>
        <tr v-for="r in ruler" :key="r.pct" :class="{ hl: r.pct === topPct }">
          <td>Top {{ r.pct }}%</td><td>{{ r.boundary }}</td><td class="n">{{ r.combos }}</td>
        </tr>
      </tbody>
    </table>
    <div v-if="adjustments.length" class="adjust">
      <div class="cheat-title">How to adjust against {{ style.name }}</div>
      <ul>
        <li v-for="(a, i) in adjustments" :key="i">{{ a }}</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.ranges {
  margin-top: 16px;
}
.cheat {
  background: var(--panel-2);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 14px;
}
.cheat-title {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--accent);
}
.mnemonic {
  font-size: 30px;
  font-weight: 800;
  letter-spacing: 0.08em;
  margin: 4px 0 8px;
}
.cheat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.cheat-item .big {
  font-size: 24px;
  font-weight: 800;
  color: var(--accent);
}
.cheat-item .ttl {
  font-weight: 600;
  font-size: 13px;
}
.dt {
  font-size: 12px;
  line-height: 1.45;
}
.sh {
  display: inline-block;
  margin-right: 10px;
}
.adjust {
  margin-top: 12px;
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
.adjust ul {
  margin: 6px 0 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.5;
}
.head {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.head label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
}
.blurb {
  margin: 4px 0 10px;
  font-size: 13px;
}
.legend {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 13px;
  margin-bottom: 10px;
}
.lg {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.lg i {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 3px;
}
.lg .ring {
  background: transparent;
  border: 2px solid #fde047;
}
.you {
  color: #fde047;
}
.grid {
  display: grid;
  grid-template-columns: repeat(13, minmax(0, 1fr));
  gap: 2px;
  max-width: 640px;
}
.cell {
  aspect-ratio: 1.15 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(8px, 1.15vw, 12px);
  font-weight: 600;
  border-radius: 3px;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
  user-select: none;
}
.cell.out {
  color: #5b6b80;
  text-shadow: none;
  font-weight: 500;
}
.cell {
  flex-direction: column;
  gap: 0;
  line-height: 1.05;
  position: relative;
}
.cell small {
  font-size: 0.72em;
  font-weight: 500;
  opacity: 0.85;
}
.cell.cut::after {
  content: '';
  position: absolute;
  top: 2px;
  right: 2px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #fde047;
  box-shadow: 0 0 2px rgba(0, 0, 0, 0.8);
}
.rc-modes {
  display: flex;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.seg {
  display: inline-flex;
}
.seg button {
  border-radius: 0;
  padding: 5px 12px;
  font-size: 13px;
}
.seg button:first-child {
  border-radius: 8px 0 0 8px;
}
.seg button:last-child {
  border-radius: 0 8px 8px 0;
  border-left: 0;
}
.seg button.on {
  background: var(--accent);
  border-color: var(--accent);
  color: #1a1204;
  font-weight: 600;
}
.chk {
  font-size: 13px;
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
.decile-bar {
  display: inline-flex;
  gap: 0;
}
.decile-bar i {
  width: 18px;
  height: 14px;
  border-radius: 0;
}
.slider-row {
  display: grid;
  grid-template-columns: minmax(200px, 280px) 1fr;
  gap: 16px;
  align-items: start;
  margin: 4px 0 12px;
  font-size: 13px;
}
.slider-row label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.slider-row input[type='range'] {
  padding: 0;
}
.slider-out {
  line-height: 1.5;
}
.ruler {
  margin-top: 12px;
  border-collapse: collapse;
  font-size: 13px;
  width: 100%;
  max-width: 640px;
}
.ruler caption {
  text-align: left;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--accent);
  padding-bottom: 4px;
}
.ruler th {
  text-align: left;
  color: var(--muted);
  font-weight: 600;
}
.ruler th,
.ruler td {
  padding: 3px 8px;
  border-bottom: 1px solid var(--border);
}
.ruler tr.hl td {
  background: rgba(245, 185, 66, 0.12);
}
.ruler .n {
  text-align: right;
}
.cell.mine {
  outline: 3px solid #fde047;
  outline-offset: -2px;
  z-index: 1;
}
.note {
  font-size: 12px;
  margin: 10px 0 0;
}
.actions-list { margin: 8px 0; display: flex; flex-direction: column; gap: 4px; }
.arow { display: grid; grid-template-columns: 10px 150px 1fr; gap: 8px; align-items: baseline; font-size: 12.5px; line-height: 1.4; }
.dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.atext { font-family: ui-monospace, monospace; word-break: break-word; }
</style>
