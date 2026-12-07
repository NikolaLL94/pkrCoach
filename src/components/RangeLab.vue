<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGame } from '../composables/useGame'
import { useProgress } from '../composables/useProgress'
import { RANK_CHARS } from '../engine/cards'
import { SPOTS } from '../engine/rangeCharts'
import type { ChartCell, SpotId } from '../engine/rangeCharts'
import { SIX_SPOTS } from '../engine/sixmax'
import type { Game } from '../engine/sixmax'
import { HAND_EQUITY } from '../engine/rankings'
import { comboCount, TOTAL_COMBOS } from '../engine/ranges'
import { afterAttempt, baselineChart, familyOf, familyRules, feedback, isDue, ladder, lowestPair, scorePaint, totals, waffle, BOX_DAYS } from '../engine/rangeLearn'
import type { Paint, Painted, PaintScore } from '../engine/rangeLearn'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const g = useGame()
const s = g.settings
const today = () => new Date().toISOString().slice(0, 10)

const mode = ref<'see' | 'paint' | 'method'>('see')
const STORY: Record<SpotId, string> = {
  'btn-open': 'You are the bully: you act last after the flop and the big blind only has 1bb in, so raise nearly everything and fold only the worst trash.',
  'bb-vs-open': 'You get a discount. You already have 1bb in, so the call is cheap: defend most hands, re-raise the strongest, call the rest.',
  'btn-vs-3bet': 'You opened and he pushed back. Re-raise the very top, call with solid hands that play well, fold the speculative ones.',
  'bb-vs-4bet': 'Two raises later the pot is big and the ranges are narrow. Only the best hands continue.',
  'short-push': 'With a short stack you shove or fold. A shove wins the blinds when he folds and still has real equity when called.',
  'short-call': 'Facing a shove, the price decides: the shorter the stack, the wider you call.',
}
const game = ref<Game>('cash6')
const spot = ref<string>('c-rfi-BTN')
const depth = ref(10)
const DEFAULT: Record<Game, string> = { hu: 'btn-open', cash6: 'c-rfi-BTN', mtt6: 't-push-BTN' }
interface Row { id: string; label: string; group: string; review: boolean; depths?: number[]; story: string }
const ALL: Row[] = [
  ...SPOTS.map((x): Row => ({ id: x.id, label: x.label, group: 'Heads-up', review: !x.short, depths: x.short ? [3, 5, 7, 8, 10, 12, 15, 20] : undefined, story: STORY[x.id] })),
  ...SIX_SPOTS.map((x): Row => ({ id: x.id, label: x.label, group: x.group, review: !x.depths, depths: x.depths, story: x.story })),
]
const gameOf = (id: string): Game => (id.startsWith('c-') ? 'cash6' : id.startsWith('t-') ? 'mtt6' : 'hu')
const rowsOfGame = computed(() => ALL.filter((r) => gameOf(r.id) === game.value))
const groups = computed(() => [...new Set(rowsOfGame.value.map((r) => r.group))])
const spotInfo = computed(() => ALL.find((x) => x.id === spot.value)!)
function setGame(gm: Game) { game.value = gm; spot.value = DEFAULT[gm]; depth.value = ALL.find((r) => r.id === spot.value)?.depths?.[3] ?? 10 }
watch(spot, (id) => { const d = ALL.find((r) => r.id === id)?.depths; if (d && !d.includes(depth.value)) depth.value = d.includes(10) ? 10 : d[Math.min(2, d.length - 1)]! })
const chart = computed(() => baselineChart(spot.value, depth.value))
const tot = computed(() => totals(chart.value))
const rows = computed(() => ladder(chart.value))
const rules = computed(() => familyRules(chart.value))
const pairLow = computed(() => lowestPair(chart.value))
const squares = computed(() => waffle(tot.value))
const label = (k: Paint) => chart.value.bands.find((b) => b.key === k)?.label ?? k
const COLORS: Record<Paint | 'fold', string> = { raise: '#f97316', call: '#22c55e', limp: '#3b82f6', fold: '#1b2530' }
const LETTER: Record<Paint, string> = { raise: 'R', call: 'C', limp: 'L' }

// ---------------------------------------------------------------- see it
const view = ref<'actions' | 'strength'>('actions')
const shape = ref(true)
const sel = ref<string>('AKs')
const cells = computed(() => chart.value.rows.flat())
const selCell = computed<ChartCell>(() => cells.value.find((c) => c.cls === sel.value) ?? cells.value[0]!)
function bg(c: ChartCell): string {
  if (view.value === 'strength') {
    const d = Math.min(9, Math.floor(c.startPct / 10))
    return `hsl(212 ${70 - d * 3}% ${62 - d * 5.2}%)`
  }
  const a = c.raise * 100
  const b = a + c.call * 100
  const l = b + c.limp * 100
  return `linear-gradient(90deg, ${COLORS.raise} 0 ${a}%, ${COLORS.call} ${a}% ${b}%, ${COLORS.limp} ${b}% ${l}%, ${COLORS.fold} ${l}% 100%)`
}
const kind = (c: ChartCell) => (c.cls.length === 2 ? 'pair' : c.cls[2] === 's' ? 'suit' : 'off')
const letters = (c: ChartCell) => (['raise', 'call', 'limp'] as const).filter((k) => c[k] >= 0.5).map((k) => LETTER[k]).join('')
const hdr = [...RANK_CHARS].reverse()
const selExplain = computed(() => {
  const c = selCell.value
  const parts = (['raise', 'call', 'limp'] as const).filter((k) => c[k] > 0).map((k) => `${label(k)} ${Math.round(c[k] * 100)}%`)
  const what = parts.length ? parts.join(', ') : 'Fold'
  const high = c.cls[0]!
  const row = rows.value.find((r) => r.high === high)
  let rule = ''
  if (c.cls.length === 2) rule = pairLow.value ? `You play pairs down to ${pairLow.value}.` : 'No pairs are played here.'
  else if (row) {
    const low = c.cls[2] === 's' ? row.suited : row.offsuit
    rule = low ? `With a ${high} ${c.cls[2] === 's' ? 'suited' : 'offsuit'} you play down to ${high}${low}${c.cls[2]}.` : `You play no ${high}-high ${c.cls[2] === 's' ? 'suited' : 'offsuit'} hands here.`
  }
  return { what, rule }
})

const storyLines = computed(() => {
  const all = rules.value.filter((r) => r.played === r.total).map((r) => r.family.toLowerCase())
  const none = rules.value.filter((r) => r.played === 0).map((r) => r.family.toLowerCase())
  const part = rules.value.filter((r) => r.played > 0 && r.played < r.total).map((r) => r.family.toLowerCase())
  const out: string[] = []
  if (all.length) out.push(`Always: ${all.join('; ')}.`)
  if (part.length) out.push(`Cutoffs live in: ${part.join('; ')}.`)
  if (none.length) out.push(`Never: ${none.join('; ')}.`)
  return out
})

// ---------------------------------------------------------------- paint it
const painted = ref<Painted>({})
const brush = ref<Paint | 'erase'>('raise')
const checked = ref<PaintScore | null>(null)
const hintShape = ref(true)
const hintStairs = ref(false)
const hintPairs = ref(false)
const showAnswer = ref(false)
const lastSaved = ref<string>('')
const hintCount = computed(() => (hintStairs.value ? 1 : 0) + (hintPairs.value ? 1 : 0))
const brushes = computed(() => chart.value.bands.map((b) => b.key as Paint))
watch([spot, depth], () => resetPaint())
watch(spot, () => { sel.value = 'AKs' })
function resetPaint() {
  painted.value = {}
  checked.value = null
  showAnswer.value = false
  hintStairs.value = false
  hintPairs.value = false
  lastSaved.value = ''
  brush.value = brushes.value[0] ?? 'raise'
}
const pairsHint = computed(() => hintPairs.value)
function paintedOf(cls: string): Paint | undefined {
  if (pairsHint.value && cls.length === 2) {
    const c = cells.value.find((x) => x.cls === cls)!
    return (['raise', 'call', 'limp'] as const).reduce<Paint | undefined>((best, k) => (c[k] >= 0.5 && (!best || c[k] > c[best]) ? k : best), undefined)
  }
  return painted.value[cls]
}
const effective = computed<Painted>(() => Object.fromEntries(cells.value.map((c) => [c.cls, paintedOf(c.cls)])))
let stroke: Paint | undefined | 'start' = 'start'
let dragging = false
function setCell(cls: string, v: Paint | undefined) {
  if (pairsHint.value && cls.length === 2) return
  const next = { ...painted.value }
  if (v) next[cls] = v
  else delete next[cls]
  painted.value = next
  if (checked.value) checked.value = null
}
function startStroke(cls: string) {
  const cur = painted.value[cls]
  stroke = brush.value === 'erase' || cur === brush.value ? undefined : brush.value
  dragging = true
  setCell(cls, stroke as Paint | undefined)
}
function onDown(e: PointerEvent) {
  const el = (e.target as HTMLElement).closest('[data-cls]') as HTMLElement | null
  if (!el || e.button > 0) return
  e.preventDefault()
  startStroke(el.dataset.cls!)
}
function onMove(e: PointerEvent) {
  if (!dragging) return
  const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('[data-cls]') as HTMLElement | null
  if (el && stroke !== 'start') setCell(el.dataset.cls!, stroke as Paint | undefined)
}
function onUp() { dragging = false }
function onKey(e: MouseEvent, cls: string) {
  if (e.detail === 0) startStroke(cls) // keyboard activation only: pointer input is handled above
  dragging = false
}
const paintedPct = computed(() => {
  let n = 0
  for (const c of cells.value) if (effective.value[c.cls]) n += comboCount(c.cls)
  return (n / TOTAL_COMBOS) * 100
})
const wrongSet = computed(() => new Set(checked.value ? [...checked.value.falsePlays.map((x) => x.cls), ...checked.value.missed.map((x) => x.cls)] : []))
const fb = computed(() => (checked.value ? feedback(checked.value) : []))
function check() {
  const sc = scorePaint(chart.value, effective.value, hintCount.value)
  checked.value = sc
  useProgress().award('range', sc.pct)
  const rec = afterAttempt(s.rangeLab[spot.value], sc.pct, hintCount.value, today())
  s.rangeLab = { ...s.rangeLab, [spot.value]: rec }
  lastSaved.value = rec.box >= 1 ? `Next review: ${BOX_DAYS[rec.box] === 1 ? 'tomorrow' : `in ${BOX_DAYS[rec.box]} days`}.` : 'Come back later today and try again.'
}
const dueSpots = computed(() => ALL.filter((x) => x.review && s.rangeLab[x.id] && isDue(s.rangeLab[x.id], today())))
const status = (id: string) => {
  const p = s.rangeLab[id]
  return !p ? 'new' : isDue(p, today()) ? 'due' : `ok until ${p.due}`
}
const answerOf = (c: ChartCell): Paint | undefined => (['raise', 'call', 'limp'] as const).reduce<Paint | undefined>((best, k) => (c[k] >= 0.5 && (!best || c[k] > c[best]) ? k : best), undefined)
function cellStyle(c: ChartCell): Record<string, string> {
  if (showAnswer.value) return { background: bg(c) }
  const p = effective.value[c.cls]
  return { background: p ? COLORS[p] : COLORS.fold }
}
const waffleColor = (k: Paint | 'fold') => COLORS[k]
const fmt = (x: number) => (x < 10 ? x.toFixed(1) : x.toFixed(0))
const barW = (k: string | null) => (k === null ? 0 : ((RANK_CHARS.indexOf(k) + 1) / 13) * 100)
</script>

<template>
  <div class="lab">
    <div class="modes" role="tablist">
      <button :class="{ on: mode === 'see' }" @click="mode = 'see'">See it</button>
      <button :class="{ on: mode === 'paint' }" @click="mode = 'paint'">Paint it from memory<span v-if="dueSpots.length" class="badge">{{ dueSpots.length }} due</span></button>
      <button :class="{ on: mode === 'method' }" @click="mode = 'method'">How to remember ranges</button>
    </div>

    <div v-if="mode !== 'method'" class="controls">
      <label>Game
        <select :value="game" @change="setGame(($event.target as HTMLSelectElement).value as Game)"><option value="cash6">6-max cash (100bb)</option><option value="mtt6">6-max tournament</option><option value="hu">Heads-up</option></select>
      </label>
      <label>Spot
        <select v-model="spot"><optgroup v-for="gr in groups" :key="gr" :label="gr"><option v-for="x in rowsOfGame.filter((r) => r.group === gr)" :key="x.id" :value="x.id">{{ x.label }}</option></optgroup></select>
      </label>
      <label v-if="spotInfo.depths">Stack
        <select v-model.number="depth"><option v-for="d in spotInfo.depths" :key="d" :value="d">{{ d }} bb</option></select>
      </label>
      <span class="muted small story">{{ spotInfo.story }}</span>
    </div>

    <!-- ================================================================ SEE IT -->
    <div v-if="mode === 'see'" class="two">
      <section class="card-panel">
        <div class="ghead">
          <div class="modes sm"><button :class="{ on: view === 'actions' }" @click="view = 'actions'">Actions</button><button :class="{ on: view === 'strength' }" @click="view = 'strength'">Strength</button></div>
          <label class="chk small"><input v-model="shape" type="checkbox" /> Shape guide</label>
        </div>
        <p class="muted small">Rows and columns are the two card ranks. <b>Pairs</b> sit on the diagonal, <b>suited</b> hands above it, <b>offsuit</b> below.</p>
        <div class="grid" role="grid" aria-label="Range chart">
          <div class="corner" />
          <div v-for="h in hdr" :key="'c' + h" class="rh">{{ h }}</div>
          <template v-for="(row, i) in chart.rows" :key="i">
            <div class="rh">{{ hdr[i] }}</div>
            <button v-for="c in row" :key="c.cls" class="cell" :class="[shape ? 'k-' + kind(c) : '', { sel: sel === c.cls, out: view === 'actions' && c.raise + c.call + c.limp < 0.5 }]" :style="{ background: bg(c) }" :aria-label="`${c.cls}`" @click="sel = c.cls">
              <span class="n">{{ c.cls }}</span><i v-if="view === 'actions'" class="lt">{{ letters(c) }}</i>
            </button>
          </template>
        </div>
        <div class="legend small">
          <span v-for="b in chart.bands" :key="b.key"><i :style="{ background: COLORS[b.key] }" />{{ b.label }} {{ fmt(chart.pct[b.key]) }}%</span>
          <span><i :style="{ background: COLORS.fold }" />Fold {{ fmt(tot.fold) }}%</span>
        </div>
      </section>

      <div class="stack">
        <section class="card-panel">
          <h3>{{ selCell.cls }}</h3>
          <p class="small"><b>{{ selExplain.what }}</b><span class="muted"> · {{ familyOf(selCell.cls) }}</span></p>
          <p class="small">{{ selExplain.rule }}</p>
          <p class="small muted">{{ comboCount(selCell.cls) }} combos · strength: top {{ fmt(selCell.endPct) }}% of hands · wins {{ ((HAND_EQUITY[selCell.cls] ?? 0) * 100).toFixed(1) }}% against a random hand</p>
        </section>

        <section class="card-panel">
          <h3>1. The number</h3>
          <div class="wrow">
            <div class="waffle" :aria-label="`${fmt(tot.played)} out of 100 hands are played`"><i v-for="(q, k) in squares" :key="k" :style="{ background: waffleColor(q) }" /></div>
            <div><div class="big">{{ fmt(tot.played) }}%</div><p class="small muted">about {{ Math.round(tot.played / 10) }} hands in 10<br />{{ tot.combos }} of 1,326 combos</p></div>
          </div>
        </section>

        <section class="card-panel">
          <h3>2. The staircase</h3>
          <p class="small muted">For each high card, the lowest kicker you still play. Learn these as one shape, not 169 hands.</p>
          <table class="stairs">
            <thead><tr><th>High card</th><th>Suited down to</th><th>Offsuit down to</th></tr></thead>
            <tbody>
              <tr><td>Pairs</td><td colspan="2"><b>{{ pairLow ? pairLow + ' and up' : 'none' }}</b></td></tr>
              <tr v-for="r in rows.filter((x) => x.suited || x.offsuit)" :key="r.high">
                <td><b>{{ r.high }}</b></td>
                <td><span class="bar s" :style="{ width: barW(r.suited) + '%' }" /><span class="v">{{ r.suited ? r.high + r.suited + 's' : '-' }}</span></td>
                <td><span class="bar o" :style="{ width: barW(r.offsuit) + '%' }" /><span class="v">{{ r.offsuit ? r.high + r.offsuit + 'o' : '-' }}</span></td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="card-panel">
          <h3>3. Remember the exceptions</h3>
          <p v-for="(l, i) in storyLines" :key="i" class="small story-line">{{ l }}</p>
          <ul class="fam small"><li v-for="r in rules" :key="r.family"><b>{{ r.family }}</b> <span class="muted">{{ r.played }}/{{ r.total }}</span><br />{{ r.rule }}</li></ul>
        </section>
      </div>
    </div>

    <!-- ================================================================ PAINT IT -->
    <div v-else-if="mode === 'paint'" class="two">
      <section class="card-panel">
        <div class="ghead">
          <div class="modes sm" role="group" aria-label="Brush">
            <button v-for="k in brushes" :key="k" :class="{ on: brush === k }" @click="brush = k"><i class="sw" :style="{ background: COLORS[k] }" />{{ label(k) }}</button>
            <button :class="{ on: brush === 'erase' }" @click="brush = 'erase'"><i class="sw" :style="{ background: COLORS.fold }" />Fold / erase</button>
          </div>
          <button class="small-btn" @click="resetPaint">Clear</button>
        </div>
        <p class="muted small">Paint the range from memory: click or drag. Unpainted hands are folds. Painted so far: <b>{{ fmt(paintedPct) }}%</b> of hands.</p>
        <div class="grid" role="grid" aria-label="Paint the range" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointerleave="onUp" @pointercancel="onUp">
          <div class="corner" />
          <div v-for="h in hdr" :key="'c' + h" class="rh">{{ h }}</div>
          <template v-for="(row, i) in chart.rows" :key="i">
            <div class="rh">{{ hdr[i] }}</div>
            <button v-for="c in row" :key="c.cls" :data-cls="c.cls" class="cell paintcell" :class="[hintShape ? 'k-' + kind(c) : '', { wrong: checked && wrongSet.has(c.cls) && !showAnswer, right: checked && !wrongSet.has(c.cls) && !showAnswer }]" :style="cellStyle(c)" :aria-label="`${c.cls} ${effective[c.cls] ? label(effective[c.cls]!) : 'fold'}`" @click="onKey($event, c.cls)">
              <span class="n">{{ c.cls }}</span>
              <i v-if="checked && wrongSet.has(c.cls) && !showAnswer && answerOf(c)" class="exp" :style="{ background: COLORS[answerOf(c)!] }" title="Should be played this way" />
              <i v-else-if="checked && wrongSet.has(c.cls) && !showAnswer" class="exp fold" title="Should be a fold">F</i>
            </button>
          </template>
        </div>
        <div class="row">
          <button class="primary" @click="check">Check my range</button>
          <button v-if="checked" @click="showAnswer = !showAnswer">{{ showAnswer ? 'Back to my paint' : 'Show the answer' }}</button>
        </div>
      </section>

      <div class="stack">
        <section class="card-panel">
          <h3>Hints <span class="muted small">(fewer is better)</span></h3>
          <label class="chk small"><input v-model="hintShape" type="checkbox" /> Shape guide (free): tint pairs, suited and offsuit areas</label>
          <label class="chk small"><input v-model="hintPairs" type="checkbox" /> Fill in the pairs for me</label>
          <label class="chk small"><input v-model="hintStairs" type="checkbox" /> Show the staircase</label>
          <table v-if="hintStairs" class="stairs">
            <thead><tr><th>High card</th><th>Suited</th><th>Offsuit</th></tr></thead>
            <tbody>
              <tr><td>Pairs</td><td colspan="2"><b>{{ pairLow ? pairLow + '+' : 'none' }}</b></td></tr>
              <tr v-for="r in rows.filter((x) => x.suited || x.offsuit)" :key="r.high"><td><b>{{ r.high }}</b></td><td>{{ r.suited ? r.high + r.suited + 's' : '-' }}</td><td>{{ r.offsuit ? r.high + r.offsuit + 'o' : '-' }}</td></tr>
            </tbody>
          </table>
        </section>

        <section v-if="checked" class="card-panel">
          <h3>Score: {{ checked.pct }}%</h3>
          <p class="small muted">{{ checked.correct }} of {{ checked.total }} hands right · {{ checked.comboPct }}% when weighted by how often each hand is dealt · {{ hintCount }} hint{{ hintCount === 1 ? '' : 's' }} · target range {{ fmt(tot.played) }}% (you painted {{ fmt(paintedPct) }}%)</p>
          <div class="progress"><i :style="{ width: checked.pct + '%' }" /></div>
          <ul class="fam small"><li v-for="(l, i) in fb" :key="i">{{ l }}</li></ul>
          <p v-if="lastSaved" class="small"><b>{{ lastSaved }}</b> {{ checked.pct >= 90 ? 'Great recall.' : 'Fix the errors above and check again.' }}</p>
          <p class="small muted">Red outline = wrong. The coloured dot shows what that hand should be. Aim for 90% or more with at most one hint to move to the next review interval.</p>
        </section>

        <section class="card-panel">
          <h3>Review schedule</h3>
          <p class="small muted">Spots return after 1, 3, 7, 14 and 30 days as you master them.</p>
          <ul class="fam small"><li v-for="x in rowsOfGame.filter((y) => y.review)" :key="x.id"><button class="linkbtn" @click="spot = x.id">{{ x.label }}</button> <span :class="status(x.id) === 'due' ? 'due' : 'muted'">{{ status(x.id) }}</span><span v-if="s.rangeLab[x.id]" class="muted"> · best {{ s.rangeLab[x.id]!.best }}%</span></li></ul>
        </section>
      </div>
    </div>

    <!-- ================================================================ METHOD -->
    <div v-else class="method">
      <section class="card-panel">
        <h2>A 5-minute method for any range</h2>
        <p class="muted">Ranges are too big to memorise hand by hand: 169 hands, several spots. These steps use well-established learning techniques so you remember the shape, not a list.</p>
        <ol class="steps">
          <li><h4>1. Look at the shape (60 seconds)</h4><p>Open <b>See it</b>. Notice three regions (pairs on the diagonal, suited above, offsuit below) and that every range is a <b>staircase</b> that gets shorter towards the bottom right. A picture plus words is easier to recall than words alone.</p><button class="small-btn" @click="mode = 'see'">Open See it</button></li>
          <li><h4>2. Chunk it</h4><p>Learn the <b>number</b> (such as 72%), the <b>staircase</b> (about 10 cutoffs) and the <b>exceptions</b> (what is not played). That is roughly 20 facts instead of 169. We show them in that order on purpose.</p></li>
          <li><h4>3. Recall, do not re-read</h4><p>Close the chart and paint it from memory in <b>Paint it</b>. Trying to retrieve something, even if you fail, builds memory far better than looking at it again. Use as few hints as possible, then drop them.</p><button class="small-btn" @click="mode = 'paint'">Open Paint it</button></li>
          <li><h4>4. Fix the worst errors only</h4><p>The feedback groups mistakes by type (for example "too loose with offsuit kings"). Correct one or two patterns, then check again. Specific feedback right after the attempt is the most useful kind.</p></li>
          <li><h4>5. Space it, then mix it</h4><p>The app schedules each spot to come back after 1, 3, 7, 14 and 30 days. Reviewing just as you start to forget is the most efficient way to keep it. Mix spots (open, defend, 3-bet) rather than doing one for an hour.</p></li>
          <li><h4>6. Use it in a hand</h4><p>Switch from the grid to decisions: <b>Train → Preflop frequencies</b> shows one hand at a time, and the <b>Table</b> coaches you live. Applying a range in a real decision links the picture to action.</p><button class="small-btn" @click="emit('go', 'train')">Open Train</button></li>
        </ol>
      </section>
      <section class="card-panel">
        <h3>Rules of thumb that make ranges stick</h3>
        <ul class="tips">
          <li><b>Say why.</b> For each cutoff, say aloud why it is there (position, price, suited or connected). Explaining to yourself helps you remember it.</li>
          <li><b>Anchor on the edges.</b> Memorise the borderline hands (the last hand you still play in each row) and fill in the rest.</li>
          <li><b>Compare, do not isolate.</b> Flip between spots (open versus defend). The differences are easier to remember than each shape alone.</li>
          <li><b>Short and often.</b> Ten minutes a day beats an hour once a week.</li>
          <li><b>Sleep helps.</b> A short review before bed and one the next morning is a strong combination.</li>
          <li><b>Do not rely on colour.</b> Each cell also carries a letter (R, C), and shapes are labelled, so it works if colours are hard to tell apart.</li>
        </ul>
        <p class="small muted">These ranges are a simplified baseline (equity-based with credit for suited and connected hands), not solver output. Use them to build the habit and the shape, then refine against solver charts or your coach.</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.lab { display: flex; flex-direction: column; gap: 14px; }
.controls { display: flex; gap: 14px; align-items: flex-end; flex-wrap: wrap; }
.controls label { display: grid; gap: 4px; font-size: 13px; color: var(--muted); }
.story { flex: 1; min-width: 260px; max-width: 70ch; }
.badge { margin-left: 8px; background: var(--accent); color: var(--accent-ink); border-radius: 999px; padding: 1px 8px; font-size: 11px; }
.two { display: grid; grid-template-columns: minmax(0, 620px) minmax(0, 1fr); gap: 16px; align-items: start; }
.stack { display: grid; gap: 14px; }
.ghead { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
.modes.sm button { padding: 5px 10px; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; }
.sw { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }
.chk { display: flex; align-items: center; gap: 8px; }
.grid { display: grid; grid-template-columns: 22px repeat(13, minmax(0, 1fr)); gap: 2px; touch-action: none; user-select: none; margin: 8px 0; }
.rh { display: grid; place-items: center; font-size: 11px; color: var(--muted); }
.cell { position: relative; aspect-ratio: 1; padding: 0; border: 0; border-radius: 4px; color: #fff; font-size: 10.5px; font-weight: 600; display: grid; place-items: center; cursor: pointer; border-top: 3px solid transparent; }
.cell .n { text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); }
.cell .lt { position: absolute; right: 2px; bottom: 0; font-size: 8px; font-style: normal; opacity: 0.85; }
.cell.out .n { color: #8a9bb0; text-shadow: none; }
.cell.k-pair { border-top-color: #facc15; }
.cell.k-suit { border-top-color: #60a5fa; }
.cell.k-off { border-top-color: #94a3b8; }
.cell.sel { outline: 2px solid #fff; outline-offset: 1px; z-index: 1; }
.cell.wrong { outline: 2px solid #ef4444; outline-offset: -1px; }
.cell .exp { position: absolute; right: 2px; top: 2px; width: 9px; height: 9px; border-radius: 50%; border: 1px solid #fff; font-size: 7px; font-style: normal; display: grid; place-items: center; }
.cell .exp.fold { background: #1b2530; }
.legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 4px; }
.legend i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
.wrow { display: flex; gap: 18px; align-items: center; }
.waffle { display: grid; grid-template-columns: repeat(10, 11px); gap: 2px; }
.waffle i { width: 11px; height: 11px; border-radius: 2px; }
.big { font-size: 38px; font-weight: 700; letter-spacing: -0.02em; color: var(--accent); }
.stairs { width: 100%; border-collapse: collapse; font-size: 13px; }
.stairs th, .stairs td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--border); position: relative; }
.stairs th { font-size: 11px; text-transform: uppercase; color: var(--muted); }
.stairs .bar { position: absolute; left: 0; top: 3px; bottom: 3px; opacity: 0.22; border-radius: 3px; }
.stairs .bar.s { background: #60a5fa; } .stairs .bar.o { background: #94a3b8; }
.stairs .v { position: relative; font-variant-numeric: tabular-nums; }
.fam { margin: 6px 0 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.story-line { margin: 2px 0; }
.row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; }
.small-btn { padding: 5px 12px; font-size: 13px; }
.linkbtn { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; text-align: left; }
.due { color: var(--warn); font-weight: 600; }
.method { display: grid; gap: 14px; max-width: 860px; }
.steps { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 14px; }
.steps li { border-top: 1px solid var(--border); padding-top: 12px; display: grid; gap: 6px; justify-items: start; }
.steps h4 { margin: 0; font-size: 15px; }
.steps p { margin: 0; line-height: 1.6; max-width: 70ch; }
.tips { margin: 8px 0; padding-left: 20px; display: grid; gap: 8px; line-height: 1.55; }
@media (max-width: 960px) { .two { grid-template-columns: 1fr; } }
@media (max-width: 520px) { .cell { font-size: 8.5px; } .grid { grid-template-columns: 16px repeat(13, minmax(0, 1fr)); gap: 1px; } .cell .lt { display: none; } }
</style>
