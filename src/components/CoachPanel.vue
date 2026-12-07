<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import type { Analysis } from '../engine/coach'
import { cardsToString } from '../engine/cards'
import { LEAK_INFO, computeStats, leakTitle } from '../engine/stats'
import { getStyle } from '../engine/styles'
import ChecklistPanel from './ChecklistPanel.vue'
import DecisionSteps from './DecisionSteps.vue'
import ExplainBlock from './ExplainBlock.vue'

const g = useGame()
const style = computed(() => getStyle(g.handStyleId.value))

const focus = computed(() => {
  const tag = g.settings.focusLeak || computeStats(g.records.value).leaks[0]?.tag || ''
  if (!tag) return null
  const info = LEAK_INFO[tag]
  const count = g.analyses.value.filter((a) => a.tags.includes(tag)).length
  return { tag, title: info?.title ?? tag, fix: info?.fix ?? '', count, chosen: !!g.settings.focusLeak }
})
const showSteps = ref(false)
const showCheck = ref(false)
const stepsSource = computed<Analysis | null>(() => g.hint.value ?? g.analyses.value[g.analyses.value.length - 1] ?? null)
const sign = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(2)
const label = (a: Analysis, key: string) => a.options.find((o) => o.key === key)?.label ?? key
</script>

<template>
  <aside class="coach card-panel">
    <div class="coach-head">
      <h2>Coach</h2>
      <div class="btns">
        <button class="steps-btn" :aria-pressed="showCheck" @click="showCheck = !showCheck">
          {{ showCheck ? 'Hide checklist' : '10-point checklist' }}
        </button>
        <button class="steps-btn" :aria-pressed="showSteps" @click="showSteps = !showSteps">
          {{ showSteps ? 'Hide steps' : 'PROFIT steps' }}
        </button>
      </div>
    </div>
    <div v-if="focus" class="focus" :title="focus.fix">
      <b>{{ focus.chosen ? 'Your focus' : 'Top leak' }}:</b> {{ focus.title }}
      <span v-if="focus.count" class="neg"> · {{ focus.count }}x this hand</span>
      <div class="muted small">{{ focus.fix }}</div>
    </div>
    <section v-if="showCheck" class="hint steps-panel">
      <ChecklistPanel :analysis="stepsSource" />
    </section>
    <section v-if="showSteps" class="hint steps-panel">
      <DecisionSteps v-if="stepsSource" :analysis="stepsSource" />
      <p v-else class="muted small">Get a hint or make a move, and the six decision steps for that spot appear here.</p>
    </section>

    <div class="opp">
      <div><strong>{{ style.name }}</strong> <span class="muted">- {{ style.blurb }}</span></div>
      <div class="tip">How to beat it: {{ style.exploit }}</div>
    </div>

    <section v-if="g.legal.value" class="hint">
      <div class="hint-head">
        <h3>Your decision</h3>
        <button v-if="!g.hint.value" :disabled="g.hintLoading.value" @click="g.computeHint()">
          {{ g.hintLoading.value ? 'Thinking...' : 'Get hint' }}
        </button>
      </div>
      <template v-if="g.hint.value">
        <p class="headline">{{ g.hint.value.headline }}</p>
        <ul class="facts">
          <li v-if="g.hint.value.equity !== null">
            Equity <b>{{ (g.hint.value.equity * 100).toFixed(0) }}%</b>
            <template v-if="g.hint.value.required !== null"> / needed <b>{{ (g.hint.value.required * 100).toFixed(0) }}%</b></template>
          </li>
          <li>Pot {{ g.hint.value.potBB.toFixed(1) }}bb<template v-if="g.hint.value.toCallBB > 0"> - to call {{ g.hint.value.toCallBB.toFixed(1) }}bb</template></li>
        </ul>
        <table v-if="g.hint.value.options.some((o) => o.ev !== null)" class="ev">
          <tbody>
            <tr v-for="o in g.hint.value.options" :key="o.key" :class="{ best: o.key === g.hint.value.recommendedKey }">
              <td>{{ o.label }}</td>
              <td class="n">{{ o.ev === null ? '-' : sign(o.ev) + 'bb' }}</td>
            </tr>
          </tbody>
        </table>
        <ul class="notes">
          <li v-for="(d, i) in g.hint.value.details" :key="i">{{ d }}</li>
        </ul>
        <ExplainBlock :why="g.hint.value.why" :how-to="g.hint.value.howTo" :pro="g.hint.value.pro" open />
      </template>
      <p v-else class="muted small">Ask for a hint, or turn on automatic hints in Settings.</p>
    </section>

    <section class="feed">
      <h3>This hand</h3>
      <p v-if="!g.analyses.value.length" class="muted small">Your decisions are reviewed here after each action.</p>
      <article v-for="a in g.analyses.value" :key="a.actionIndex" class="item">
        <div class="item-head">
          <span class="chip" :class="'v-' + a.verdict">{{ a.verdict }}</span>
          <span class="street">{{ a.street }}</span>
          <span class="muted">{{ cardsToString(a.hole) }}<template v-if="a.board.length"> | {{ cardsToString(a.board) }}</template></span>
        </div>
        <p class="headline">
          You chose <b>{{ label(a, a.chosenKey) }}</b>; best: <b>{{ label(a, a.recommendedKey) }}</b>
          <span v-if="a.evLossBB !== null && a.evLossBB > 0.01" class="neg"> (-{{ a.evLossBB.toFixed(2) }}bb)</span>
        </p>
        <ul class="notes">
          <li v-for="(d, i) in a.details" :key="i">{{ d }}</li>
        </ul>
        <div v-if="a.tags.length" class="tags">
          <span v-for="t in a.tags" :key="t" class="tag">{{ leakTitle(t) }}</span>
        </div>
        <ExplainBlock :why="a.why" :how-to="a.howTo" :pro="a.pro" :open="['inaccuracy', 'mistake', 'blunder'].includes(a.verdict)" />
      </article>
    </section>
    <p class="foot muted small">EV figures are model estimates against a range inferred from the betting - a guide, not solver output.</p>
  </aside>
</template>

<style scoped>
.coach-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.steps-btn { font-size: 12px; }
.focus { font-size: 12.5px; padding: 6px 8px; border-left: 3px solid var(--accent); background: var(--panel-2); border-radius: 4px; }
.btns { display: flex; gap: 6px; flex-wrap: wrap; }
.coach {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: calc(100vh - 90px);
  overflow-y: auto;
  position: sticky;
  top: 10px;
}
h3 {
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.opp {
  font-size: 13px;
  line-height: 1.45;
}
.tip {
  margin-top: 4px;
  color: var(--accent);
}
.hint,
.item {
  background: var(--panel-2);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
}
.hint-head,
.item-head {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: space-between;
}
.item-head {
  justify-content: flex-start;
  flex-wrap: wrap;
}
.street {
  text-transform: capitalize;
  font-size: 12px;
  color: var(--muted);
}
.headline {
  margin: 8px 0 4px;
  font-size: 14px;
}
.facts,
.notes {
  margin: 4px 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.45;
}
.notes {
  color: var(--text-2);
}
.ev {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin: 6px 0;
}
.ev td {
  padding: 3px 6px;
  border-bottom: 1px solid var(--border);
}
.ev .n {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.ev tr.best td {
  color: var(--good);
  font-weight: 600;
}
.feed {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 6px;
}
.tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  background: #2b3a4d;
  color: var(--text-2);
}
.small {
  font-size: 12px;
}
.foot {
  margin: 0;
}
</style>
