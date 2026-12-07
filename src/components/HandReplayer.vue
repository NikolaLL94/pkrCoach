<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { parseCard } from '../engine/cards'
import type { ReplayHand } from '../engine/hhReplay'
import PlayingCard from './PlayingCard.vue'

const props = defineProps<{ hand: ReplayHand; hasPrev?: boolean; hasNext?: boolean }>()
const emit = defineEmits<{ (e: 'prev'): void; (e: 'next'): void }>()

const idx = ref(0)
const playing = ref(false)
const speed = ref(1)
const stopAtMe = ref(true)
let timer: ReturnType<typeof setTimeout> | null = null

const last = computed(() => props.hand.steps.length - 1)
const step = computed(() => props.hand.steps[Math.min(idx.value, last.value)]!)
const bb = computed(() => props.hand.bb || 1)
const f = (chips: number) => { const v = chips / bb.value; return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1) }
const short = (n: string) => (n === props.hand.hero ? 'You' : n.length > 8 ? n.slice(0, 6) : n)
const card = (s: string): number | null => { try { return parseCard(s) } catch { return null } }

const ordered = computed(() => {
  const seats = [...props.hand.seats].sort((a, b) => a.seat - b.seat)
  const h = seats.findIndex((s) => s.isHero)
  return [...seats.slice(h), ...seats.slice(0, h)]
})
function place(k: number, n: number): Record<string, string> {
  const th = (2 * Math.PI * k) / n
  return { left: `${50 - 41 * Math.sin(th)}%`, top: `${50 + 41 * Math.cos(th)}%` }
}
const seats = computed(() => ordered.value.map((s, k) => {
  const st = step.value
  const folded = st.folded.includes(s.name)
  const cards = s.isHero ? props.hand.heroCards : (st.shown[s.name] ?? null)
  const win = st.kind === 'win' && st.actor === s.name
  return { ...s, style: place(k, ordered.value.length), folded, cards, stack: st.stacks[s.name] ?? 0, bet: st.bets[s.name] ?? 0, turn: st.actor === s.name, win }
}))
const board = computed(() => step.value.board)
const heroSteps = computed(() => props.hand.steps.map((s, i) => ({ s, i })).filter((x) => x.s.isHero && ['fold', 'check', 'call', 'bet', 'raise', 'allin'].includes(x.s.kind)))

function go(i: number) { idx.value = Math.max(0, Math.min(last.value, i)) }
function stop() { playing.value = false; if (timer) { clearTimeout(timer); timer = null } }
function loop() {
  if (!playing.value) return
  if (idx.value >= last.value) { stop(); return }
  timer = setTimeout(() => {
    idx.value++
    const st = props.hand.steps[idx.value]!
    if (stopAtMe.value && st.isHero && st.notes.length) { stop(); return }
    loop()
  }, 1000 / speed.value)
}
function toggle() {
  if (playing.value) { stop(); return }
  if (idx.value >= last.value) idx.value = 0
  playing.value = true
  loop()
}
function nextDecision() { const n = heroSteps.value.find((x) => x.i > idx.value); if (n) { stop(); go(n.i) } }
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowRight') { e.preventDefault(); stop(); go(idx.value + 1) }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); go(idx.value - 1) }
  else if (e.key === ' ') { e.preventDefault(); toggle() }
}
watch(() => props.hand.id, () => { stop(); idx.value = 0 })
onBeforeUnmount(stop)
const gradeText = { wrong: 'Wrong', medium: 'Medium', ok: 'OK', good: 'Good' } as const
const streetOf = (s: string) => s[0]!.toUpperCase() + s.slice(1)
</script>

<template>
  <div class="rp" tabindex="0" aria-label="Hand replay" @keydown="key">
    <div class="rp-head">
      <b>Hand #{{ hand.id.slice(-6) }}</b>
      <span class="chip" :class="'g-' + hand.grade">{{ gradeText[hand.grade] }}</span>
      <span class="muted small">{{ hand.pos ?? '' }} · {{ hand.stackBB.toFixed(0) }}bb · {{ hand.tourney }}</span>
      <span :class="hand.resultBB >= 0 ? 'pos-n' : 'neg-n'" class="res">{{ hand.resultBB > 0 ? '+' : '' }}{{ hand.resultBB }}bb</span>
    </div>

    <div class="felt">
      <div class="center">
        <div class="board"><PlayingCard v-for="i in 5" :key="i" :card="board[i - 1] ? card(board[i - 1]!) : null" small /></div>
        <div class="pot">Pot {{ f(step.pot) }}bb</div>
      </div>
      <div v-for="x in seats" :key="x.name" class="seat" :class="{ turn: x.turn, folded: x.folded, me: x.isHero, win: x.win }" :style="x.style">
        <div class="cards">
          <template v-if="x.cards"><PlayingCard v-for="(c, i) in x.cards" :key="i" :card="card(c)" small /></template>
          <template v-else-if="!x.folded"><PlayingCard face-down small /><PlayingCard face-down small /></template>
        </div>
        <div class="nm">{{ short(x.name) }} <span v-if="x.pos" class="pos">{{ x.pos }}</span></div>
        <div class="stk">{{ f(x.stack) }}bb</div>
        <div v-if="x.bet" class="bet">{{ f(x.bet) }}</div>
      </div>
    </div>

    <p class="now" role="status" :class="{ me: step.isHero }">
      <span class="st">{{ streetOf(step.street) }}</span> {{ step.text }}
    </p>
    <ul v-if="step.notes.length" class="notes">
      <li v-for="(n, i) in step.notes" :key="i" :class="n.good ? 'good' : 'bad'"><b>{{ n.good ? 'Good:' : 'Check this:' }}</b> {{ n.text }}</li>
    </ul>

    <div class="ctl">
      <button :disabled="idx === 0" aria-label="First step" @click="stop(); go(0)">⏮</button>
      <button :disabled="idx === 0" aria-label="Back one step" @click="stop(); go(idx - 1)">◀</button>
      <button class="primary" :aria-label="playing ? 'Pause' : 'Play'" @click="toggle">{{ playing ? 'Pause' : 'Play' }}</button>
      <button :disabled="idx >= last" aria-label="Forward one step" @click="stop(); go(idx + 1)">▶</button>
      <button :disabled="idx >= last" aria-label="Last step" @click="stop(); go(last)">⏭</button>
      <button :disabled="!heroSteps.some((x) => x.i > idx)" @click="nextDecision">My next decision</button>
    </div>
    <input class="scrub" type="range" min="0" :max="last" :value="idx" aria-label="Position in hand" @input="stop(); go(Number(($event.target as HTMLInputElement).value))" />
    <div class="opts small muted">
      <label><input v-model="stopAtMe" type="checkbox" /> Pause at my decisions</label>
      <label>Speed <select v-model.number="speed"><option :value="0.5">0.5x</option><option :value="1">1x</option><option :value="2">2x</option></select></label>
      <span>Step {{ idx + 1 }} of {{ last + 1 }} · arrow keys step, space plays</span>
      <span class="sp" />
      <button :disabled="!hasPrev" @click="emit('prev')">Previous hand</button>
      <button :disabled="!hasNext" @click="emit('next')">Next hand</button>
    </div>

    <details class="log">
      <summary>All actions</summary>
      <ol><li v-for="(s, i) in hand.steps" :key="i" :class="{ cur: i === idx, me: s.isHero }"><button @click="stop(); go(i)"><span class="st">{{ streetOf(s.street) }}</span> {{ s.text }}<i v-if="s.notes.length" class="dot" :class="s.notes.some((n) => !n.good) ? 'bad' : 'good'" /></button></li></ol>
    </details>
  </div>
</template>

<style scoped>
.rp { display: grid; gap: 10px; outline: none; }
.rp:focus-visible { box-shadow: 0 0 0 2px var(--accent); border-radius: 10px; }
.rp-head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.res { margin-left: auto; font-weight: 700; }
.chip.g-wrong { background: #7a1f1f; color: #fff; }
.chip.g-medium { background: #8a6200; color: #fff; }
.chip.g-ok { background: var(--panel-2); border: 1px solid var(--border); }
.chip.g-good { background: #1f6b3a; color: #fff; }
.felt { position: relative; width: 100%; aspect-ratio: 16 / 10; min-height: 330px; border-radius: 999px / 50%; background: radial-gradient(ellipse at center, var(--felt-1) 0%, var(--felt-2) 100%); border: 6px solid rgba(0, 0, 0, 0.25); box-sizing: border-box; }
.center { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid; gap: 8px; justify-items: center; }
.board { display: flex; gap: 4px; }
.pot { color: #fff; font-weight: 600; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); font-size: 14px; }
.seat { position: absolute; transform: translate(-50%, -50%); display: grid; gap: 2px; justify-items: center; background: rgba(10, 18, 28, 0.82); color: #e6edf5; border: 2px solid transparent; border-radius: 12px; padding: 6px 10px; min-width: 88px; font-size: 12px; }
.seat.turn { border-color: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.3); }
.seat.win { border-color: #34d399; }
.seat.folded { opacity: 0.4; }
.seat.me { background: rgba(16, 36, 60, 0.92); }
.cards { display: flex; gap: 2px; min-height: 40px; }
.nm { font-weight: 600; display: flex; gap: 6px; align-items: center; }
.pos { font-size: 10px; padding: 0 6px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.3); }
.stk { font-variant-numeric: tabular-nums; }
.bet { position: absolute; bottom: -14px; background: #f59e0b; color: #1b1300; border-radius: 999px; padding: 0 8px; font-weight: 700; font-size: 11px; }
.now { margin: 6px 0 0; padding: 8px 12px; background: var(--panel-2); border-radius: 8px; border: 1px solid var(--border); }
.now.me { border-color: var(--accent); }
.st { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); margin-right: 6px; }
.notes { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.notes li { padding: 8px 12px; border-radius: 8px; font-size: 13px; line-height: 1.45; border-left: 4px solid; background: var(--panel-2); }
.notes li.bad { border-color: #e5534b; }
.notes li.good { border-color: #34d399; }
.ctl { display: flex; gap: 8px; flex-wrap: wrap; }
.scrub { width: 100%; }
.opts { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
.opts .sp { flex: 1; }
.log ol { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 2px; max-height: 260px; overflow: auto; }
.log li button { width: 100%; text-align: left; background: transparent; border: 0; padding: 4px 8px; border-radius: 6px; font-size: 13px; cursor: pointer; color: var(--text); }
.log li.cur button { background: var(--panel-2); font-weight: 600; }
.log li.me button { color: var(--accent); }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-left: 8px; }
.dot.bad { background: #e5534b; } .dot.good { background: #34d399; }
@media (max-width: 640px) { .felt { min-height: 300px; } .seat { min-width: 70px; padding: 4px 6px; } }
</style>
