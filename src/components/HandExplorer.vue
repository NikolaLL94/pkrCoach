<script setup lang="ts">
import { computed, ref } from 'vue'
import { equityVsTop, exploreHand, normalizeClass } from '../engine/handExplorer'
import { rangeText, chartFor, BASELINE } from '../engine/rangeCharts'
import { mulberry32 } from '../engine/cards'

const input = ref('A2o')
const cls = computed(() => normalizeClass(input.value))
const e = computed(() => (cls.value ? exploreHand(cls.value) : null))
const sim = ref<{ pct: number; eq: number }[]>([])
const simFor = ref('')
const busy = ref(false)

function simulate() {
  if (!cls.value) return
  busy.value = true
  // let the button repaint before the simulation blocks the thread
  setTimeout(() => {
    const rng = mulberry32(Date.now() % 100000)
    sim.value = [10, 25, 50].map((pct) => ({ pct, eq: equityVsTop(cls.value!, pct, rng, 4000) }))
    simFor.value = cls.value!
    busy.value = false
  }, 20)
}
const landmarks = [5, 10, 20, 33, 50].map((pct) => ({ pct, text: rangeText(chartFor({ ...BASELINE, open: pct }, 'btn-open'), 'raise') }))
const examples = ['A2o', 'K9o', 'T9s', '77', 'AKo', '72o']
const f1 = (x: number) => x.toFixed(1)
const f0 = (x: number) => x.toFixed(0)
</script>

<template>
  <div class="hx">
    <div class="row">
      <label class="small">Starting hand
        <input v-model="input" type="text" maxlength="4" placeholder="A2o, KQs, 77" aria-label="Starting hand" />
      </label>
      <span v-for="x in examples" :key="x"><button class="chip" @click="input = x">{{ x }}</button></span>
    </div>
    <p v-if="!e" class="down small">Type a hand like A2o (offsuit), KQs (suited) or 77 (pair).</p>

    <ol v-else class="steps">
      <li>
        <b>1. Count the combinations.</b> A pair has 6 combinations (4 suits choose 2), a suited hand 4, an offsuit hand 12 (4 × 3).
        {{ e.cls }} = <b>{{ e.combos }}</b>. The whole deck has 1,326 starting combinations.
      </li>
      <li>
        <b>2. Rank it, then add up what beats it.</b> Hands are ordered by how often they win against a random hand. Stronger than {{ e.cls }}:
        pairs <b>{{ e.stronger.pairs }}</b> + suited <b>{{ e.stronger.suited }}</b> + offsuit <b>{{ e.stronger.offsuit }}</b>
        = <b>{{ e.stronger.total }}</b> combinations.
      </li>
      <li>
        <b>3. Divide by 1,326.</b> {{ e.stronger.total }} ÷ 1,326 = <b>{{ f1(e.strongerPct) }}%</b> of all hands are better, so {{ e.cls }} starts at the top {{ f1(e.startPct) }}%
        and its own {{ e.combos }} combinations end at {{ f1(e.endPct) }}%. That is where "top {{ f0(e.endPct) }}%" comes from: {{ e.cls }} is about the {{ f0(e.endPct) }}th percentile from the top.
      </li>
      <li>
        <b>4. Equity against a random hand.</b> Deal your hand against a random one many thousands of times: {{ e.cls }} wins (ties count half) about
        <b>{{ f1(e.equity) }}%</b>. This is the number the ranking is built from.
        <table class="tbl nb">
          <thead><tr><th>Neighbours in the ranking</th><th>Equity</th><th>Combos</th><th>Top %</th></tr></thead>
          <tbody>
            <tr v-for="n in e.neighbours" :key="n.cls" :class="{ me: n.current }">
              <td>{{ n.cls }}</td><td class="n">{{ f1(n.equity) }}%</td><td class="n">{{ n.combos }}</td><td class="n">{{ f1(n.endPct) }}%</td>
            </tr>
          </tbody>
        </table>
      </li>
      <li>
        <b>5. Estimate it in your head.</b> {{ e.estimate.formula }}.
        <div class="calc">
          <div v-for="(s, i) in e.estimate.steps" :key="i">{{ s }}</div>
        </div>
        Real value {{ f1(e.equity) }}%, estimate {{ e.estimate.value }}%, off by {{ f1(Math.abs(e.equity - e.estimate.value)) }} points (typical error ±{{ e.estimate.typicalError }}).
      </li>
      <li>
        <b>6. But a random hand is not your opponent.</b> Equity against realistic ranges is lower.
        <button class="primary" :disabled="busy" @click="simulate">{{ busy ? 'Simulating...' : 'Simulate vs top 10% / 25% / 50%' }}</button>
        <div v-if="sim.length && simFor === e.cls" class="calc">
          <div v-for="s in sim" :key="s.pct">{{ e.cls }} vs the top {{ s.pct }}% of hands: about <b>{{ f0(s.eq) }}%</b></div>
          <div class="muted small">Simulated, accurate to about ±1 point.</div>
        </div>
      </li>
      <li>
        <b>7. Remember the landmarks.</b> You cannot add up 169 hands at the table, but you can remember where the top slices end:
        <div class="calc">
          <div v-for="l in landmarks" :key="l.pct"><b>Top {{ l.pct }}%</b>: {{ l.text }}</div>
        </div>
        Every ace is inside the top third (the weakest, A2o, ends at 32.7%), which is why "any ace" is a good rule for a wide opening or defending range.
      </li>
    </ol>
  </div>
</template>

<style scoped>
.hx { display: flex; flex-direction: column; gap: 8px; }
.row { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; }
.row input { width: 90px; font-size: 16px; text-transform: none; }
.chip { padding: 2px 10px; border-radius: 999px; font-size: 12px; }
.steps { margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.55; display: flex; flex-direction: column; gap: 10px; }
.calc { margin: 6px 0; padding: 6px 10px; border-left: 3px solid var(--accent); background: var(--panel-2); border-radius: 4px; font-family: ui-monospace, monospace; font-size: 12.5px; }
.nb { margin-top: 6px; max-width: 420px; }
.me { background: rgba(255, 255, 255, 0.07); font-weight: 600; }
.down { color: #ff9d6c; }
</style>
