<script setup lang="ts">
import type { Analysis } from '../engine/coach'
import { cardsToString } from '../engine/cards'
import { leakTitle } from '../engine/stats'
import ExplainBlock from './ExplainBlock.vue'

defineProps<{ hint: Analysis | null; analyses: Analysis[]; canHint: boolean; loading?: boolean }>()
const emit = defineEmits<{ (e: 'hint'): void }>()
const sign = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(2)
const label = (a: Analysis, key: string) => a.options.find((o) => o.key === key)?.label ?? key
</script>

<template>
  <aside class="coach card-panel" aria-label="Coach">
    <h2>Coach</h2>
    <section class="hint">
      <div class="hint-head">
        <h3>Your decision</h3>
        <button v-if="!hint && canHint" :disabled="loading" @click="emit('hint')">{{ loading ? 'Thinking...' : 'Get hint' }}</button>
      </div>
      <template v-if="hint">
        <p class="headline">{{ hint.headline }}</p>
        <ul class="facts">
          <li v-if="hint.equity !== null">Equity <b>{{ (hint.equity * 100).toFixed(0) }}%</b><template v-if="hint.required !== null"> / needed <b>{{ (hint.required * 100).toFixed(0) }}%</b></template></li>
          <li>Pot {{ hint.potBB.toFixed(1) }}bb<template v-if="hint.toCallBB > 0"> - to call {{ hint.toCallBB.toFixed(1) }}bb</template></li>
        </ul>
        <table v-if="hint.options.some((o) => o.ev !== null && o.ev !== 0)" class="ev">
          <tbody>
            <tr v-for="o in hint.options" :key="o.key" :class="{ best: o.key === hint.recommendedKey }"><td>{{ o.label }}</td><td class="n">{{ o.ev === null ? '-' : sign(o.ev) + 'bb' }}</td></tr>
          </tbody>
        </table>
        <ul class="notes"><li v-for="(d, i) in hint.details" :key="i">{{ d }}</li></ul>
        <ExplainBlock :why="hint.why" :how-to="hint.howTo" :pro="hint.pro" open />
      </template>
      <p v-else class="muted small">{{ canHint ? 'Ask for a hint before you act, or turn on automatic hints in Settings.' : 'The coach reviews each of your decisions as you make it.' }}</p>
    </section>
    <section class="feed">
      <h3>This hand</h3>
      <p v-if="!analyses.length" class="muted small">Your decisions are reviewed here after each action.</p>
      <article v-for="a in analyses" :key="a.actionIndex" class="item">
        <div class="item-head">
          <span class="chip" :class="'v-' + a.verdict">{{ a.verdict }}</span>
          <span class="street">{{ a.street }}</span>
          <span class="muted">{{ cardsToString(a.hole) }}<template v-if="a.board.length"> | {{ cardsToString(a.board) }}</template></span>
        </div>
        <p class="headline">You chose <b>{{ label(a, a.chosenKey) }}</b>; best: <b>{{ label(a, a.recommendedKey) }}</b><span v-if="a.evLossBB !== null && a.evLossBB > 0.01" class="neg"> (-{{ a.evLossBB.toFixed(2) }}bb)</span></p>
        <ul class="notes"><li v-for="(d, i) in a.details" :key="i">{{ d }}</li></ul>
        <div v-if="a.tags.length" class="tags"><span v-for="t in a.tags" :key="t" class="tag">{{ leakTitle(t) }}</span></div>
        <ExplainBlock :why="a.why" :how-to="a.howTo" :pro="a.pro" :open="['inaccuracy', 'mistake', 'blunder'].includes(a.verdict)" />
      </article>
    </section>
    <p class="foot muted small">EV figures are model estimates against ranges inferred from seats and betting; multiway equity is approximated. A guide, not solver output.</p>
  </aside>
</template>

<style scoped>
.coach { display: flex; flex-direction: column; gap: 14px; max-height: calc(100vh - 90px); overflow-y: auto; position: sticky; top: 10px; }
h3 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
.hint, .item { background: var(--panel-2); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
.hint-head, .item-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.item-head { justify-content: flex-start; }
.headline { font-weight: 600; line-height: 1.4; }
.facts { display: flex; gap: 14px; flex-wrap: wrap; list-style: none; padding: 0; margin: 6px 0; font-size: 13px; }
.ev { width: 100%; font-size: 13px; border-collapse: collapse; margin: 6px 0; }
.ev td { padding: 2px 4px; }
.ev .n { text-align: right; font-variant-numeric: tabular-nums; }
.ev tr.best { color: var(--accent); font-weight: 600; }
.notes { margin: 6px 0; padding-left: 18px; font-size: 13px; line-height: 1.45; }
.tags { display: flex; gap: 6px; flex-wrap: wrap; margin: 6px 0; }
.tag { font-size: 11.5px; padding: 2px 8px; border-radius: 999px; background: var(--panel); border: 1px solid var(--border); }
.feed { display: grid; gap: 8px; }
.street { text-transform: capitalize; font-size: 12px; color: var(--muted); }
.neg { color: var(--danger, #e5534b); }
.foot { margin: 0; }
</style>
