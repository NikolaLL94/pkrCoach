<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { cardsToString } from '../engine/cards'
import type { HandRecord } from '../engine/record'
import { handToText } from '../engine/review'
import { leakTitle } from '../engine/stats'
import { summarizeHand } from '../engine/study'
import { getStyle } from '../engine/styles'
import PlayingCard from './PlayingCard.vue'
import ExplainBlock from './ExplainBlock.vue'
import { describeAction } from '../engine/game'
import { HERO } from '../engine/record'

const g = useGame()
const onlyFlagged = ref(false)
const selectedId = ref<string | null>(null)
const copied = ref(false)

const list = computed(() => {
  let r = [...g.records.value].reverse()
  if (onlyFlagged.value) r = r.filter((x) => x.analyses.some((a) => ['inaccuracy', 'mistake', 'blunder'].includes(a.verdict)))
  return r.slice(0, 300)
})
const selected = computed(() => g.records.value.find((r) => r.id === selectedId.value) ?? null)

const sign = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1)
const worst = (r: HandRecord) => {
  const order = ['blunder', 'mistake', 'inaccuracy']
  return order.find((v) => r.analyses.some((a) => a.verdict === v)) ?? null
}

const streets = computed(() => {
  const r = selected.value
  if (!r) return []
  const out: { street: string; board: number[]; lines: { who: string; text: string; analysis?: HandRecord['analyses'][number] }[] }[] = []
  r.actions.forEach((a, i) => {
    let g2 = out[out.length - 1]
    if (!g2 || g2.street !== a.street) {
      const n = a.street === 'preflop' ? 0 : a.street === 'flop' ? 3 : a.street === 'turn' ? 4 : 5
      g2 = { street: a.street, board: r.board.slice(0, n), lines: [] }
      out.push(g2)
    }
    g2.lines.push({
      who: a.seat === HERO ? 'You' : 'Villain',
      text: describeAction(a, r.bb),
      analysis: a.seat === HERO ? r.analyses.find((x) => x.actionIndex === i) : undefined,
    })
  })
  return out
})

async function copyHand() {
  if (!selected.value) return
  const text = handToText(selected.value)
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    setTimeout(() => (copied.value = false), 1800)
  } catch {
    window.prompt('Copy hand history:', text)
  }
}
async function del() {
  if (!selected.value) return
  const id = selected.value.id
  selectedId.value = null
  await g.removeHand(id)
}
</script>

<template>
  <div class="hist">
    <section class="card-panel list">
      <div class="toolbar">
        <label><input type="checkbox" v-model="onlyFlagged" /> Only hands with flagged decisions</label>
        <span class="muted">{{ g.records.value.length }} hands saved</span>
      </div>
      <p v-if="!list.length" class="muted">Nothing here yet.</p>
      <button v-for="r in list" :key="r.id" class="row" :title="summarizeHand(r)" :class="{ sel: r.id === selectedId }" @click="selectedId = r.id">
        <span class="no">#{{ r.handNo }}</span>
        <span class="cards">{{ cardsToString(r.hole[0]) }}</span>
        <span class="muted">{{ getStyle(r.styleId).name }} - {{ (Math.min(...r.startStacks) / r.bb).toFixed(0) }}bb</span>
        <span class="muted small sumline">{{ summarizeHand(r).split(' · ').slice(0, 3).join(' · ') }}</span>
        <span v-if="worst(r)" class="chip" :class="'v-' + worst(r)">{{ worst(r) }}</span>
        <span class="res" :class="r.heroNetBB >= 0 ? 'pos' : 'neg'">{{ sign(r.heroNetBB) }}bb</span>
      </button>
    </section>

    <section class="card-panel detail">
      <p v-if="!selected" class="muted">Select a hand to review it.</p>
      <template v-else>
        <div class="head">
          <h2>Hand #{{ selected.handNo }}</h2>
          <span :class="selected.heroNetBB >= 0 ? 'pos' : 'neg'" class="big">{{ sign(selected.heroNetBB) }}bb</span>
        </div>
        <p class="muted small summary">{{ summarizeHand(selected) }} · {{ selected.gameMode === 'match' ? 'tournament' : 'cash' }}</p>
        <div class="holes">
          <div>
            <div class="muted small">You</div>
            <div class="pair"><PlayingCard small :card="selected.hole[0][0]" /><PlayingCard small :card="selected.hole[0][1]" /></div>
          </div>
          <div>
            <div class="muted small">Villain ({{ getStyle(selected.styleId).name }}){{ selected.showdown ? '' : ' - not shown' }}</div>
            <div class="pair">
              <PlayingCard small :card="selected.showdown ? selected.hole[1][0] : null" :face-down="!selected.showdown" />
              <PlayingCard small :card="selected.showdown ? selected.hole[1][1] : null" :face-down="!selected.showdown" />
            </div>
          </div>
        </div>
        <div v-for="s in streets" :key="s.street" class="street">
          <div class="street-head">
            <strong>{{ s.street }}</strong>
            <span class="board"><PlayingCard v-for="c in s.board" :key="c" small :card="c" /></span>
          </div>
          <div v-for="(l, i) in s.lines" :key="i" class="line">
            <div>
              <span :class="l.who === 'You' ? 'you' : 'vil'">{{ l.who }}</span> {{ l.text }}
              <span v-if="l.analysis" class="chip" :class="'v-' + l.analysis.verdict">{{ l.analysis.verdict }}</span>
            </div>
            <div v-if="l.analysis && ['inaccuracy', 'mistake', 'blunder'].includes(l.analysis.verdict)" class="note">
              Best: {{ l.analysis.options.find((o) => o.key === l.analysis!.recommendedKey)?.label }}
              <span v-if="l.analysis.evLossBB"> (-{{ l.analysis.evLossBB.toFixed(2) }}bb)</span>
              <span v-for="t in l.analysis.tags" :key="t" class="tag">{{ leakTitle(t) }}</span>
              <ul>
                <li v-for="(d, k) in l.analysis.details" :key="k">{{ d }}</li>
              </ul>
              <ExplainBlock :why="l.analysis.why" :how-to="l.analysis.howTo" :pro="l.analysis.pro" />
            </div>
          </div>
        </div>
        <div class="actions">
          <button @click="copyHand">{{ copied ? 'Copied!' : 'Copy hand text' }}</button>
          <button class="danger" @click="del">Delete hand</button>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.hist {
  display: grid;
  grid-template-columns: minmax(300px, 420px) 1fr;
  gap: 16px;
  align-items: start;
}
@media (max-width: 900px) {
  .hist {
    grid-template-columns: 1fr;
  }
}
.toolbar {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 13px;
  flex-wrap: wrap;
}
.list {
  max-height: calc(100vh - 110px);
  overflow-y: auto;
}
.row {
  display: grid;
  grid-template-columns: 48px 70px 1fr auto auto;
  gap: 8px;
  align-items: center;
  width: 100%;
  text-align: left;
  margin-bottom: 4px;
  font-size: 13px;
}
.row.sel {
  border-color: var(--accent);
}
.no {
  color: var(--muted);
}
.res {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  min-width: 58px;
  text-align: right;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.big {
  font-size: 22px;
  font-weight: 700;
}
.holes {
  display: flex;
  gap: 32px;
  margin: 12px 0;
}
.pair,
.board {
  display: flex;
  gap: 4px;
}
.small {
  font-size: 12px;
  margin-bottom: 4px;
}
.street {
  border-top: 1px solid var(--border);
  padding: 10px 0;
}
.street-head {
  display: flex;
  gap: 14px;
  align-items: center;
  text-transform: capitalize;
  margin-bottom: 6px;
}
.line {
  margin: 4px 0;
  font-size: 14px;
}
.you {
  color: var(--accent);
  font-weight: 600;
}
.vil {
  color: #93c5fd;
  font-weight: 600;
}
.note {
  margin: 4px 0 6px 12px;
  padding: 8px 10px;
  background: var(--panel-2);
  border-left: 3px solid var(--warn);
  border-radius: 6px;
  font-size: 13px;
}
.note ul {
  margin: 6px 0 0;
  padding-left: 18px;
  color: var(--text-2);
}
.tag {
  font-size: 11px;
  padding: 2px 8px;
  margin-left: 6px;
  border-radius: 6px;
  background: #2b3a4d;
  color: var(--text-2);
}
.actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}
</style>
