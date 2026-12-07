<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { HERO, VILLAIN } from '../engine/record'
import { getStyle } from '../engine/styles'
import ActionBar from './ActionBar.vue'
import CoachPanel from './CoachPanel.vue'
import PlayingCard from './PlayingCard.vue'
import RangeChart from './RangeChart.vue'
import { handClassOf } from '../engine/cards'

const g = useGame()
const showRanges = ref(false)
const COACH_PX = { normal: '400px', wide: '580px', xl: '760px' } as const
const coachPx = computed(() => COACH_PX[g.settings.coachWidth] ?? COACH_PX.wide)
const rangeStyleId = computed(() => (g.hand.value ? g.handStyleId.value : g.settings.styleId))
const heroClass = computed(() => {
  const h = g.hand.value?.players[HERO]
  return h ? handClassOf(h.hole[0], h.hole[1]) : null
})
const bar = ref<InstanceType<typeof ActionBar> | null>(null)

const hand = computed(() => g.hand.value)
// re-evaluated whenever the match counters change
const tour = computed(() => (g.settings.gameMode === 'match' ? (g.matchHands.value, g.matchStacks.value, g.tournamentCtx()) : null))
const bb = computed(() => g.currentBB.value)
const hero = computed(() => hand.value?.players[HERO])
const villain = computed(() => hand.value?.players[VILLAIN])
const style = computed(() => getStyle(g.handStyleId.value))
const fmt = (chips: number) => {
  const v = chips / bb.value
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}
const board = computed(() => (hand.value ? hand.value.board.slice(0, g.boardShown.value) : []))
const finished = computed(() => !!hand.value?.finished)
const handOver = computed(() => finished.value && g.showResult.value)
const heroIsButton = computed(() => g.buttonSeat.value === HERO)

const resultText = computed(() => {
  const r = hand.value?.result
  if (!r || !handOver.value) return ''
  const winBB = (Math.abs(r.net[HERO]) / bb.value).toFixed(1)
  if (r.winners.length === 2) return `Split pot (${r.handNames?.[0] ?? ''})`
  const heroWon = r.winners[0] === HERO
  const how = r.reason === 'fold' ? (heroWon ? 'villain folds' : 'you folded') : r.handNames?.[r.winners[0]!]
  return heroWon ? `You win ${winBB}bb - ${how}` : `Villain wins ${winBB}bb - ${how}`
})
const heroWon = computed(() => (hand.value?.result?.net[HERO] ?? 0) > 0)

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
  const k = e.key.toLowerCase()
  if ((k === 'd' || k === ' ') && (!hand.value || finished.value) && !g.busy.value) {
    e.preventDefault()
    void g.deal()
  } else if (g.legal.value && !g.busy.value) {
    const la = g.legal.value
    if (k === 'f' && la.canFold) void g.heroAct({ type: 'fold' })
    else if (k === 'c' && la.canCheck) void g.heroAct({ type: 'check' })
    else if (k === 'c' && la.canCall) void g.heroAct({ type: 'call' })
    else if (k === 'r') bar.value?.raise()
    else if (k === 'h') void g.computeHint()
  }
  if (k === 'g') showRanges.value = !showRanges.value
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="layout" :style="{ '--coach-w': coachPx }">
    <section class="felt-wrap">
      <div v-if="tour" class="tour muted small" title="Tournament status">
        <b>Level {{ tour.level }}/{{ tour.levels }}</b>
        <span>blinds {{ tour.sb }}/{{ tour.bb }}</span>
        <span v-if="tour.nextBb">next {{ tour.nextSb }}/{{ tour.nextBb }} in {{ tour.handsLeftInLevel }} hands</span>
        <span>stacks {{ (tour.heroChips / tour.bb).toFixed(0) }} vs {{ (tour.villainChips / tour.bb).toFixed(0) }}bb</span>
        <span>M {{ ((tour.heroChips) / (tour.sb + tour.bb)).toFixed(1) }}</span>
        <span>chip share {{ ((tour.heroChips / (tour.heroChips + tour.villainChips)) * 100).toFixed(0) }}%</span>
      </div>
      <div class="toolbar">
        <div class="seg" title="Width of the coach panel">
          <span class="seg-label muted">Coach width</span>
          <button v-for="w in (['normal', 'wide', 'xl'] as const)" :key="w" :class="{ on: g.settings.coachWidth === w }" @click="g.settings.coachWidth = w">
            {{ w === 'xl' ? 'XL' : w }}
          </button>
        </div>
        <button :class="{ on: showRanges }" @click="showRanges = !showRanges">
          {{ showRanges ? 'Hide ranges' : 'Show ranges' }} <kbd>G</kbd>
        </button>
      </div>
      <div class="felt">
        <!-- villain -->
        <div class="seat top">
          <div class="cards">
            <template v-if="hand">
              <PlayingCard :card="g.villainRevealed.value ? villain!.hole[0] : null" :face-down="!g.villainRevealed.value" />
              <PlayingCard :card="g.villainRevealed.value ? villain!.hole[1] : null" :face-down="!g.villainRevealed.value" />
            </template>
          </div>
          <div class="plate" :class="{ active: hand?.toAct === VILLAIN && !finished }">
            <span class="name">{{ style.name }}</span>
            <span class="stack">{{ villain ? fmt(villain.stack) : '-' }} bb</span>
            <span v-if="hand && g.buttonSeat.value === VILLAIN" class="btn-d">D</span>
          </div>
          <div class="bet" v-if="villain && villain.bet > 0">{{ fmt(villain.bet) }}</div>
          <div class="think" v-if="g.thinking.value">thinking...</div>
        </div>

        <!-- middle -->
        <div class="middle">
          <div class="board">
            <PlayingCard v-for="i in 5" :key="i" :card="board[i - 1] ?? null" />
          </div>
          <div class="pot" v-if="hand">Pot {{ fmt(g.pot.value) }} bb</div>
          <div v-if="resultText" class="result" :class="heroWon ? 'win' : 'lose'">{{ resultText }}</div>
        </div>

        <!-- hero -->
        <div class="seat bottom">
          <div class="bet" v-if="hero && hero.bet > 0">{{ fmt(hero.bet) }}</div>
          <div class="plate hero" :class="{ active: hand?.toAct === HERO && !finished }">
            <span class="name">You</span>
            <span class="stack">{{ hero ? fmt(hero.stack) : '-' }} bb</span>
            <span v-if="hand && heroIsButton" class="btn-d">D</span>
          </div>
          <div class="cards">
            <template v-if="hand">
              <PlayingCard :card="hero!.hole[0]" />
              <PlayingCard :card="hero!.hole[1]" />
            </template>
          </div>
        </div>
      </div>

      <RangeChart v-if="showRanges" :default-style-id="rangeStyleId" :hero-class="heroClass" />

      <div class="controls">
        <template v-if="g.legal.value && hand">
          <div class="turn">Your turn</div>
          <ActionBar
            ref="bar"
            :legal="g.legal.value"
            :bb="bb"
            :street="hand.street"
            :current-bet="hand.currentBet"
            :hero-bet="hero!.bet"
            :disabled="g.busy.value"
            @act="g.heroAct"
          />
          <p class="keys muted">Keys: F fold - C check/call - R raise - H hint - G ranges</p>
        </template>
        <template v-else-if="!hand || finished">
          <div v-if="g.matchOver.value && g.settings.gameMode === 'match'" class="matchover">
            Match over - {{ (g.matchStacks.value[HERO] ?? 0) > 0 ? 'you won the match!' : 'you were eliminated.' }}
          </div>
          <button class="primary big" :disabled="g.busy.value || (!!hand && !handOver)" @click="g.deal()">
            {{ !hand ? 'Deal first hand' : g.matchOver.value ? 'New match' : 'Next hand' }}
          </button>
          <p class="keys muted">
            Hand #{{ g.handNo.value }}
            <template v-if="g.settings.gameMode === 'match'"> - match hand {{ g.matchHands.value + 1 }} - blinds {{ g.blinds()[0] }}/{{ g.blinds()[1] }}</template>
            <template v-else> - cash game, blinds 0.5/1 bb</template>
            - press D
          </p>
        </template>
        <p v-else class="muted">{{ g.thinking.value ? 'Villain is thinking...' : g.busy.value ? 'Reviewing your play...' : '' }}</p>
      </div>
    </section>

    <CoachPanel />
  </div>
</template>

<style scoped>
.tour { display: flex; flex-wrap: wrap; gap: 4px 12px; padding: 4px 8px; margin-bottom: 4px; border: 1px solid var(--border, #2a3a44); border-radius: 6px; }
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--coach-w, 580px);
  gap: 16px;
  align-items: start;
}
@media (max-width: 980px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
.toolbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 14px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.seg {
  display: inline-flex;
  align-items: center;
}
.seg-label {
  font-size: 12px;
  margin-right: 8px;
}
.seg button {
  border-radius: 0;
  padding: 4px 11px;
  font-size: 12px;
  text-transform: capitalize;
}
.seg button:nth-of-type(1) {
  border-radius: 8px 0 0 8px;
}
.seg button:last-of-type {
  border-radius: 0 8px 8px 0;
}
.seg button + button {
  border-left: 0;
}
.seg button.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}
.toolbar > button.on {
  border-color: var(--accent);
  color: var(--accent);
}
kbd {
  font-size: 11px;
  padding: 1px 6px;
  margin-left: 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--muted);
}
.felt {
  position: relative;
  border-radius: 28px;
  background: radial-gradient(ellipse at center, var(--felt-1) 0%, var(--felt-2) 100%);
  border: 8px solid #3a2a1a;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.5), 0 10px 30px rgba(0, 0, 0, 0.4);
  --card-w: 44px;
  --card-h: 62px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  min-height: clamp(330px, calc(100vh - 380px), 440px);
}
.seat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  position: relative;
}
.cards {
  display: flex;
  gap: 6px;
  min-height: var(--card-h, 62px);
}
.plate {
  display: flex;
  gap: 10px;
  align-items: center;
  background: rgba(10, 16, 22, 0.85);
  border: 2px solid var(--border);
  border-radius: 999px;
  padding: 6px 16px;
  font-size: 13px;
  position: relative;
}
.plate.active {
  border-color: var(--accent);
  box-shadow: 0 0 14px rgba(245, 185, 66, 0.5);
}
.plate .name {
  font-weight: 600;
}
.plate .stack {
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.btn-d {
  background: #f8fafc;
  color: #111;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
}
.bet {
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.25);
  padding: 2px 12px;
  border-radius: 999px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #fde68a;
}
.think {
  position: absolute;
  right: 12%;
  top: 40%;
  font-size: 13px;
  color: #d1fae5;
  font-style: italic;
}
.middle {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.board {
  display: flex;
  gap: 8px;
}
.pot {
  background: rgba(0, 0, 0, 0.5);
  padding: 4px 16px;
  border-radius: 999px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.result {
  padding: 6px 18px;
  border-radius: 10px;
  font-weight: 700;
  font-size: 17px;
}
.result.win {
  background: rgba(52, 211, 153, 0.9);
  color: #052e1b;
}
.result.lose {
  background: rgba(248, 113, 113, 0.92);
  color: #3b0707;
}
.controls {
  /* pinned to the bottom of the window so Fold/Check/Call/Raise are always reachable */
  position: sticky;
  bottom: 0;
  z-index: 10;
  margin-top: 12px;
  padding: 12px 10px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-height: 100px;
  background: rgba(14, 19, 25, 0.96);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 -8px 20px rgba(0, 0, 0, 0.45);
}
.turn {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
}
.big {
  padding: 12px 32px;
  font-size: 17px;
}
.keys {
  font-size: 12px;
  margin: 0;
}
.matchover {
  font-weight: 700;
  color: var(--accent);
}
</style>
