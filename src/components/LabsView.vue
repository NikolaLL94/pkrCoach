<script setup lang="ts">
import { computed, ref } from 'vue'
import MttLab from './MttLab.vue'
import { useGame } from '../composables/useGame'
import { bankrollNeeded, handsToKnowWinrate, matchResults, rakePer100, riskOfRuin, winrateStats } from '../engine/bankroll'
import { PRIZE_SETS, makeSpot } from '../engine/icmTrainer'
import type { IcmSpot } from '../engine/icmTrainer'
import { BASELINE, chartFor, rangeText } from '../engine/rangeCharts'
import { callShovePct, pushPct } from '../engine/ranges'
import { zoneOf } from '../engine/tournament'

const g = useGame()
const part = ref<'tour' | 'mtt' | 'cash'>('tour')

// ---- tournament: push/fold reference
const depth = ref(10)
const pushChart = computed(() => chartFor(BASELINE, 'short-push', depth.value))
const callChart = computed(() => chartFor(BASELINE, 'short-call', depth.value))
const zone = computed(() => zoneOf(depth.value))
const mHeadsUp = computed(() => depth.value / 1.5) // stack in bb ÷ (SB + BB = 1.5bb)

// ---- tournament: ICM bubble trainer
const prizeId = ref('bubble')
const spot = ref<IcmSpot | null>(null)
const picked = ref<'push' | 'fold' | null>(null)
const score = ref({ n: 0, right: 0, chipWrong: 0 })
function newSpot() {
  const p = PRIZE_SETS.find((x) => x.id === prizeId.value)!.prizes
  spot.value = makeSpot(Math.random, p)
  picked.value = null
}
function answer(a: 'push' | 'fold') {
  if (!spot.value || picked.value) return
  picked.value = a
  score.value.n++
  if (a === spot.value.best) score.value.right++
  if (spot.value.best !== spot.value.chipBest) score.value.chipWrong++
}
const results = computed(() => matchResults(g.records.value))
const won = computed(() => results.value.filter((r) => r.won).length)

// ---- cash: bankroll
const cashRecs = computed(() => g.records.value.filter((r) => r.gameMode === 'cash'))
const wr = computed(() => winrateStats(cashRecs.value))
const useData = ref(true)
const manualWr = ref(5)
const manualSd = ref(110)
const buyIns = ref(30)
const buyInBB = ref(100)
const rate = computed(() => (useData.value && wr.value.hands >= 100 ? wr.value.bb100 : manualWr.value))
const sd = computed(() => (useData.value && wr.value.hands >= 100 ? wr.value.sd100 : manualSd.value))
const bankBB = computed(() => buyIns.value * buyInBB.value)
const ror = computed(() => riskOfRuin(rate.value, sd.value, bankBB.value))
const need5 = computed(() => bankrollNeeded(rate.value, sd.value, 0.05))
const need1 = computed(() => bankrollNeeded(rate.value, sd.value, 0.01))
const handsNeeded = computed(() => handsToKnowWinrate(sd.value, 5))

// ---- cash: rake
const rk = ref({ flopPct: 60, avgPotBB: 8, rakePct: 5, capBB: 3 })
const rake = computed(() => rakePer100(rk.value))

const p0 = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`
const n1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '∞')
const nk = (x: number) => (Number.isFinite(x) ? Math.round(x).toLocaleString() : '∞')
</script>

<template>
  <div class="labs">
    <div class="modes">
      <button :class="{ on: part === 'tour' }" @click="part = 'tour'">Heads-up tournament</button>
      <button :class="{ on: part === 'mtt' }" @click="part = 'mtt'">Real tournaments (MTT)</button>
      <button :class="{ on: part === 'cash' }" @click="part = 'cash'">Cash lab</button>
    </div>

    <MttLab v-if="part === 'mtt'" />

    <template v-else-if="part === 'tour'">
      <section class="card-panel">
        <h3>Short-stack push/fold by depth</h3>
        <label class="small">Effective stack: <b>{{ depth }}bb</b>
          <input v-model.number="depth" type="range" min="4" max="25" step="1" />
        </label>
        <p class="small">
          Zone: <b>{{ zone.label }}</b> · M ≈ {{ n1(mHeadsUp) }} (stack ÷ 1.5bb).
          Button shoves <b>{{ pushPct(depth).toFixed(0) }}%</b>, big blind calls a shove <b>{{ callShovePct(depth).toFixed(0) }}%</b>.
        </p>
        <p class="rng"><b>Shove:</b> {{ rangeText(pushChart, 'raise') }}</p>
        <p class="rng"><b>Call a shove:</b> {{ rangeText(callChart, 'call') }}</p>
        <p class="muted small">{{ zone.advice }} Approximate Nash-style charts, not exact solver output.</p>
      </section>

      <section class="card-panel">
        <h3>ICM bubble trainer (3 players)</h3>
        <p class="muted small">
          You are the small blind, the button has folded, and the big blind calls with a typical range. Graded by prize equity, not chips: with several prizes left a lost chip costs more than a won chip gains.
        </p>
        <div class="row">
          <select v-model="prizeId" @change="newSpot()">
            <option v-for="p in PRIZE_SETS" :key="p.id" :value="p.id">{{ p.label }}</option>
          </select>
          <button class="primary" @click="newSpot()">{{ spot ? 'New spot' : 'Start' }}</button>
          <span class="muted small">{{ score.right }}/{{ score.n }} correct · chip EV would mislead you {{ score.chipWrong }}x</span>
        </div>
        <template v-if="spot">
          <p class="prompt">
            Stacks: you <b>{{ spot.stacks[0] }}bb</b>, big blind <b>{{ spot.stacks[1] }}bb</b>, button <b>{{ spot.stacks[2] }}bb</b>. You hold <b>{{ spot.cls }}</b>.
            Effective stack {{ spot.effBB }}bb. Push or fold?
          </p>
          <div class="opts">
            <button :class="{ right: picked && spot.best === 'push', wrong: picked === 'push' && spot.best !== 'push' }" :disabled="!!picked" @click="answer('push')">Push all-in</button>
            <button :class="{ right: picked && spot.best === 'fold', wrong: picked === 'fold' && spot.best !== 'fold' }" :disabled="!!picked" @click="answer('fold')">Fold</button>
          </div>
          <p v-if="picked" class="fb"><b>{{ picked === spot.best ? 'Correct.' : 'Not quite.' }}</b> {{ spot.explain }}</p>
        </template>
      </section>

      <section class="card-panel">
        <h3>Your tournament results</h3>
        <p v-if="!results.length" class="muted">Finish a freezeout match (Settings → Tournament) and its result appears here.</p>
        <template v-else>
          <p class="small">{{ won }} won of {{ results.length }} matches ({{ ((won / results.length) * 100).toFixed(0) }}%). Heads-up, a skilled player wins well over half.</p>
          <table class="tbl">
            <tbody>
              <tr v-for="(r, i) in [...results].reverse().slice(0, 15)" :key="i">
                <td>{{ new Date(r.endedAt).toLocaleDateString() }}</td>
                <td :class="r.won ? 'up' : 'down'">{{ r.won ? 'Won' : 'Lost' }}</td>
                <td class="muted small">{{ r.hands }} hands · started {{ r.startBB.toFixed(0) }}bb</td>
              </tr>
            </tbody>
          </table>
        </template>
      </section>
    </template>

    <template v-else>
      <section class="card-panel">
        <h3>Win rate, variance and bankroll</h3>
        <p class="small" v-if="wr.hands">
          Your cash results: <b>{{ n1(wr.bb100) }} bb/100</b> over {{ wr.hands }} hands, 95% range {{ n1(wr.lo) }} to {{ n1(wr.hi) }}, standard deviation {{ n1(wr.sd100) }} bb/100.
        </p>
        <p class="muted small" v-else>No cash hands yet. The numbers below use the manual inputs.</p>
        <label class="check"><input v-model="useData" type="checkbox" /> Use my results (needs 100+ cash hands)</label>
        <div class="inputs">
          <label>Win rate bb/100<input v-model.number="manualWr" type="number" step="0.5" :disabled="useData && wr.hands >= 100" /></label>
          <label>Std dev bb/100<input v-model.number="manualSd" type="number" :disabled="useData && wr.hands >= 100" /></label>
          <label>Bankroll (buy-ins)<input v-model.number="buyIns" type="number" min="1" /></label>
          <label>Buy-in (bb)<input v-model.number="buyInBB" type="number" min="1" /></label>
        </div>
        <ol class="calc">
          <li>Bankroll = {{ buyIns }} × {{ buyInBB }} = <b>{{ nk(bankBB) }}bb</b>.</li>
          <li>Risk of ruin = exp(−2 × {{ n1(rate) }} × {{ nk(bankBB) }} ÷ {{ n1(sd) }}²) = <b>{{ rate > 0 ? p0(ror) : '100% (no winning rate)' }}</b>.</li>
          <li>For 5% risk you need <b>{{ nk(need5) }}bb</b> ({{ n1(need5 / buyInBB) }} buy-ins); for 1% risk <b>{{ nk(need1) }}bb</b> ({{ n1(need1 / buyInBB) }} buy-ins).</li>
          <li>To know your win rate within ±5bb/100 you need about <b>{{ nk(handsNeeded) }}</b> hands, so judge yourself by decision quality, not short-term results.</li>
        </ol>
      </section>

      <section class="card-panel">
        <h3>What does rake cost you?</h3>
        <div class="inputs">
          <label>Hands seeing a flop %<input v-model.number="rk.flopPct" type="number" /></label>
          <label>Average pot (bb)<input v-model.number="rk.avgPotBB" type="number" step="0.5" /></label>
          <label>Rake %<input v-model.number="rk.rakePct" type="number" step="0.5" /></label>
          <label>Cap (bb)<input v-model.number="rk.capBB" type="number" step="0.5" /></label>
        </div>
        <ol class="calc">
          <li>Rake per pot = min({{ rk.avgPotBB }} × {{ rk.rakePct }}%, {{ rk.capBB }}) = <b>{{ n1(Math.min((rk.avgPotBB * rk.rakePct) / 100, rk.capBB)) }}bb</b>.</li>
          <li>Per 100 hands = {{ rk.flopPct }} flops × that = <b>{{ n1(rake.total) }}bb</b> taken, about <b>{{ n1(rake.yours) }}bb/100</b> paid by you (half, heads-up).</li>
        </ol>
        <p class="muted small">Why it matters: a 5bb/100 winner before rake can be a break-even player after it. Look for low-rake or rakeback games.</p>
      </section>

      <section class="card-panel">
        <h3>Deep-stack play (150bb and more)</h3>
        <ul class="small">
          <li>SPR stays high: one pair is a medium hand, not a stack-off. Over SPR 10 you need two pair or better to commit.</li>
          <li>Position is worth more: the player in position realises more equity every street, so open wider on the button and defend tighter out of position.</li>
          <li>3-bet pots get bigger: 4-bet with the top of your range and some suited bluffs; avoid flat-calling out of position with marginal hands.</li>
          <li>Use the SPR and geometric-bet drills in Know by heart, and play 150-250bb in Settings to practise.</li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.labs { display: flex; flex-direction: column; gap: 14px; max-width: 920px; }
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 6px 0; }
.rng { font-family: ui-monospace, monospace; font-size: 12.5px; word-break: break-word; margin: 4px 0; }
.prompt { font-size: 15px; line-height: 1.5; margin: 10px 0; }
.opts { display: flex; gap: 8px; }
.opts button { padding: 10px 18px; font-size: 15px; }
.opts .right { background: #1f7a45; color: #fff; }
.opts .wrong { background: #8a2f2f; color: #fff; }
.fb { font-size: 13.5px; line-height: 1.5; }
.up { color: #7fd99a; }
.down { color: #ff9d6c; }
</style>
