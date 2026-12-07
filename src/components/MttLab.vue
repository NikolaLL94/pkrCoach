<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import {
  MAX_ICM_PLAYERS, bootstrapDownswing, bountyInChips, icmAnalysis, mWithAntes, payoutStructure,
  pkoRequiredEquity, probLossAfter, stageSteps, tourneyInsights, tourneyStats, tourneysToKnowROI,
} from '../engine/mtt'
import type { IcmResult, TourneyEntry } from '../engine/mtt'
import { MTT_CONCEPTS } from '../engine/mttConcepts'

const g = useGame()
const s = g.settings

// ---- concepts
const open = ref<string | null>(null)

// ---- payouts
const field = ref(500)
const paidPct = ref(15)
const steep = ref(1.3)
const buyIn = ref(20)
const payouts = computed(() => payoutStructure(field.value, paidPct.value, steep.value))
const pool = computed(() => field.value * buyIn.value)
const shownPay = computed(() => payouts.value.slice(0, 10))

// ---- stage coach
const st = ref({ players: 120, paid: 75, field: 500, stack: 24000, avgStack: 30000, sb: 400, bb: 800, ante: 100, bigBlindAnte: false })
const stageOut = computed(() => stageSteps(st.value))
const m = computed(() => mWithAntes(st.value))

// ---- ICM
const stacksText = ref('5000, 3000, 2000, 1000')
const prizesText = ref('50, 30, 20')
const hero = ref(1)
const icm = ref<IcmResult | null>(null)
const icmErr = ref('')
const nums = (t: string) => t.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x >= 0 && t.trim() !== '')
function runIcm() {
  icmErr.value = ''
  const stacks = nums(stacksText.value)
  const prizes = nums(prizesText.value)
  if (stacks.length < 2 || stacks.length > MAX_ICM_PLAYERS) { icmErr.value = `Enter 2-${MAX_ICM_PLAYERS} stacks.`; icm.value = null; return }
  if (!prizes.length) { icmErr.value = 'Enter at least one prize.'; icm.value = null; return }
  if (stacks.some((x) => x <= 0)) { icmErr.value = 'Stacks must be above zero.'; icm.value = null; return }
  if (hero.value < 1 || hero.value > stacks.length) { icmErr.value = 'Your seat must be one of the players.'; icm.value = null; return }
  icm.value = icmAnalysis(stacks, prizes, hero.value - 1)
}
const total = computed(() => (icm.value ? icm.value.equities.reduce((a, b) => a + b, 0) : 0))

// ---- PKO
const pko = ref({ call: 10, potAfter: 30, bounty: 25, buyIn: 100, chips: 10000, pool: 0.5, share: 0.5 })
const bountyChips = computed(() => bountyInChips(pko.value.bounty * pko.value.share, pko.value.buyIn, pko.value.chips, pko.value.pool))
const pkoNeed = computed(() => pkoRequiredEquity(pko.value.call, pko.value.potAfter, bountyChips.value))
const plainNeed = computed(() => pko.value.call / pko.value.potAfter)

// ---- tracker
const blank = () => ({ name: '', buyIn: 20, fee: 2, players: 500, finish: 100, prize: 0 })
const form = ref(blank())
const entries = computed<TourneyEntry[]>(() => s.tourneys)
const stats = computed(() => tourneyStats(entries.value))
const insights = computed(() => tourneyInsights(stats.value))
function add() {
  const f = form.value
  if (f.buyIn <= 0 || f.players < 2 || f.finish < 1 || f.finish > f.players || f.prize < 0) return
  s.tourneys = [...s.tourneys, { id: `${Date.now()}`, ts: Date.now(), name: f.name.trim() || 'Tournament', buyIn: f.buyIn, fee: f.fee, players: f.players, finish: f.finish, prize: f.prize }]
  form.value = { ...blank(), buyIn: f.buyIn, fee: f.fee, players: f.players }
}
function remove(id: string) {
  s.tourneys = s.tourneys.filter((e) => e.id !== id)
}
const sd = ref(6)
const roiPct = ref(20)
const vN = ref(1000)
const downswing = computed(() => bootstrapDownswing(entries.value, vN.value, 400, Math.random))

const p0 = (x: number) => `${(x * 100).toFixed(0)}%`
const f1 = (x: number | null) => (x === null || !Number.isFinite(x) ? '-' : x.toFixed(1))
const money = (x: number) => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(0)
</script>

<template>
  <div class="mtt">
    <section class="card-panel">
      <h3>Advanced concepts for real tournaments</h3>
      <p class="muted small">Tap a concept for why it matters and how to work it out yourself.</p>
      <article v-for="c in MTT_CONCEPTS" :key="c.id" class="concept" :class="{ open: open === c.id }">
        <button class="head" :aria-expanded="open === c.id" @click="open = open === c.id ? null : c.id">
          <span class="tag">{{ c.tag }}</span> <b>{{ c.title }}</b>
          <span class="muted small"> - {{ c.short }}</span>
        </button>
        <div v-if="open === c.id" class="more">
          <p><b>Why.</b> {{ c.why }}</p>
          <p><b>How to work it out.</b> {{ c.how }}</p>
        </div>
      </article>
    </section>

    <section class="card-panel">
      <h3>Stage coach: where am I and what changes?</h3>
      <div class="inputs">
        <label>Players left<input v-model.number="st.players" type="number" min="2" /></label>
        <label>Places paid<input v-model.number="st.paid" type="number" min="1" /></label>
        <label>Field size<input v-model.number="st.field" type="number" min="2" /></label>
        <label>Your stack<input v-model.number="st.stack" type="number" min="1" /></label>
        <label>Average stack<input v-model.number="st.avgStack" type="number" min="1" /></label>
        <label>Small blind<input v-model.number="st.sb" type="number" min="0" /></label>
        <label>Big blind<input v-model.number="st.bb" type="number" min="1" /></label>
        <label>Ante<input v-model.number="st.ante" type="number" min="0" :disabled="st.bigBlindAnte" /></label>
      </div>
      <label class="check"><input v-model="st.bigBlindAnte" type="checkbox" /> Big-blind ante format</label>
      <p class="small">M with antes: <b>{{ f1(m) }}</b></p>
      <ol class="calc"><li v-for="(x, i) in stageOut" :key="i"><b>{{ x.title }}.</b> {{ x.text }}</li></ol>
    </section>

    <section class="card-panel">
      <h3>ICM for up to {{ MAX_ICM_PLAYERS }} players, with bubble factors</h3>
      <div class="inputs">
        <label>Stacks (comma separated)<input v-model="stacksText" type="text" /></label>
        <label>Prizes (comma separated)<input v-model="prizesText" type="text" /></label>
        <label>Your seat (1 = first stack)<input v-model.number="hero" type="number" min="1" :max="MAX_ICM_PLAYERS" /></label>
      </div>
      <button class="primary" @click="runIcm">Calculate</button>
      <p v-if="icmErr" class="down small">{{ icmErr }}</p>
      <template v-if="icm">
        <table class="tbl">
          <thead><tr><th>Player</th><th>Chips share</th><th>Prize equity</th><th>Equity ÷ chips</th></tr></thead>
          <tbody>
            <tr v-for="(e, i) in icm.equities" :key="i" :class="{ me: i === hero - 1 }">
              <td>{{ i + 1 }}{{ i === hero - 1 ? ' (you)' : '' }}</td>
              <td class="n">{{ p0(icm.chipShare[i]!) }}</td>
              <td class="n">{{ e.toFixed(1) }}%</td>
              <td class="n">{{ (e / total / icm.chipShare[i]!).toFixed(2) }}x</td>
            </tr>
          </tbody>
        </table>
        <p class="muted small">Equity ÷ chips below 1 means a player's chips are worth less than their share; the chip leader is usually below 1, short stacks above 1.</p>
        <h4>Calling an equal-stakes all-in from seat {{ hero }}</h4>
        <table class="tbl">
          <thead><tr><th>Against</th><th>Risk (chips)</th><th>Bubble factor</th><th>Equity needed</th><th>Extra over 50%</th></tr></thead>
          <tbody>
            <tr v-for="r in icm.rows" :key="r.villain">
              <td>Seat {{ r.villain + 1 }}</td>
              <td class="n">{{ r.effective }}</td>
              <td class="n">{{ f1(r.bubbleFactor) }}</td>
              <td class="n">{{ p0(r.requiredEquity) }}</td>
              <td class="n">+{{ (r.riskPremium * 100).toFixed(0) }}%</td>
            </tr>
          </tbody>
        </table>
        <p class="muted small">Required equity = (now − lose) ÷ (win − lose) in prize equity. Pot odds still apply on top when there is dead money, so treat this as the price for a plain equal-stakes call.</p>
      </template>
    </section>

    <section class="card-panel">
      <h3>Bounty (PKO) call calculator</h3>
      <div class="inputs">
        <label>Call (chips)<input v-model.number="pko.call" type="number" min="1" /></label>
        <label>Pot after your call<input v-model.number="pko.potAfter" type="number" min="1" /></label>
        <label>Villain bounty ($)<input v-model.number="pko.bounty" type="number" min="0" /></label>
        <label>Buy-in ($)<input v-model.number="pko.buyIn" type="number" min="1" /></label>
        <label>Starting chips<input v-model.number="pko.chips" type="number" min="1" /></label>
        <label>Prize-pool share of buy-in<input v-model.number="pko.pool" type="number" min="0.1" max="1" step="0.05" /></label>
        <label>Share you collect in cash<input v-model.number="pko.share" type="number" min="0" max="1" step="0.25" /></label>
      </div>
      <ol class="calc">
        <li>Bounty in chips = {{ pko.bounty }} × {{ pko.share }} ÷ ({{ pko.buyIn }} × {{ pko.pool }} ÷ {{ pko.chips }}) = <b>{{ Math.round(bountyChips) }}</b> chips.</li>
        <li>Without the bounty you need {{ pko.call }} ÷ {{ pko.potAfter }} = <b>{{ p0(plainNeed) }}</b>.</li>
        <li>With it you need {{ pko.call }} ÷ ({{ pko.potAfter }} + {{ Math.round(bountyChips) }}) = <b>{{ p0(pkoNeed) }}</b>.</li>
      </ol>
      <p class="muted small">Progressive knockouts pay half the bounty in cash and add half to your own bounty (set "share you collect" to 0.5). ICM still applies on top of this.</p>
    </section>

    <section class="card-panel">
      <h3>Field and payout structure</h3>
      <div class="inputs">
        <label>Entries<input v-model.number="field" type="number" min="2" /></label>
        <label>Buy-in ($)<input v-model.number="buyIn" type="number" min="1" /></label>
        <label>Paid %<input v-model.number="paidPct" type="number" min="1" max="50" /></label>
        <label>Top-heavy (1 flat, 2 steep)<input v-model.number="steep" type="number" step="0.1" min="0.5" max="3" /></label>
      </div>
      <p class="small">Prize pool {{ money(pool) }}; {{ payouts.length }} places paid; first place {{ money((pool * payouts[0]!) / 100) }}; min-cash {{ money((pool * payouts[payouts.length - 1]!) / 100) }}.</p>
      <table class="tbl"><tbody>
        <tr v-for="(p, i) in shownPay" :key="i"><td>{{ i + 1 }}</td><td class="n">{{ p.toFixed(1) }}%</td><td class="n">{{ money((pool * p) / 100) }}</td></tr>
      </tbody></table>
      <p class="muted small">Use these percentages as the prize list in the ICM calculator to see how a real structure changes your decisions.</p>
    </section>

    <section class="card-panel">
      <h3>Your tournament results</h3>
      <div class="inputs">
        <label>Name<input v-model="form.name" type="text" /></label>
        <label>Buy-in<input v-model.number="form.buyIn" type="number" min="1" /></label>
        <label>Fee<input v-model.number="form.fee" type="number" min="0" /></label>
        <label>Entries<input v-model.number="form.players" type="number" min="2" /></label>
        <label>Your finish<input v-model.number="form.finish" type="number" min="1" /></label>
        <label>Total won (incl. bounties)<input v-model.number="form.prize" type="number" min="0" /></label>
      </div>
      <button class="primary" @click="add">Add result</button>
      <template v-if="stats.n">
        <table class="tbl">
          <tbody>
            <tr><td>Tournaments</td><td class="n">{{ stats.n }}</td><td>Average buy-in</td><td class="n">{{ money(stats.abi ?? 0) }}</td></tr>
            <tr><td>Invested</td><td class="n">{{ money(stats.invested) }}</td><td>Returned</td><td class="n">{{ money(stats.returned) }}</td></tr>
            <tr><td>Profit</td><td class="n" :class="stats.profit >= 0 ? 'up' : 'down'">{{ money(stats.profit) }}</td><td>ROI</td><td class="n">{{ f1(stats.roi) }}%</td></tr>
            <tr><td>In the money</td><td class="n">{{ f1(stats.itm) }}%</td><td>Final tables</td><td class="n">{{ f1(stats.finalTables) }}%</td></tr>
            <tr><td>Average finish</td><td class="n">{{ f1(stats.avgFinishPct) }}% of field</td><td>Wins / best cash</td><td class="n">{{ stats.wins }} / {{ money(stats.bestCash) }}</td></tr>
          </tbody>
        </table>
        <ul class="small"><li v-for="(t, i) in insights" :key="i">{{ t }}</li></ul>
        <h4>Variance</h4>
        <div class="inputs">
          <label>ROI to test (%)<input v-model.number="roiPct" type="number" /></label>
          <label>Std dev per entry (buy-ins)<input v-model.number="sd" type="number" min="1" step="0.5" /></label>
          <label>Number of entries<input v-model.number="vN" type="number" min="10" step="100" /></label>
        </div>
        <ol class="calc">
          <li>Chance of being at a loss after {{ vN }} entries = Φ(−{{ roiPct / 100 }} × √{{ vN }} ÷ {{ sd }}) = <b>{{ p0(probLossAfter(roiPct / 100, sd, vN)) }}</b>.</li>
          <li>Entries needed to know your ROI within ±10%: (1.96 × {{ sd }} ÷ 0.10)² = <b>{{ Math.round(tourneysToKnowROI(sd, 0.1)).toLocaleString() }}</b>.</li>
        </ol>
        <p v-if="downswing" class="small">
          Resampling your own results over {{ vN }} entries: median {{ downswing.medianProfit.toFixed(0) }} buy-ins, 5th to 95th percentile {{ downswing.p5Profit.toFixed(0) }} to {{ downswing.p95Profit.toFixed(0) }}, chance of a loss {{ p0(downswing.probLoss) }}, a 1-in-20 downswing of {{ downswing.p95WorstDrawdown.toFixed(0) }} buy-ins.
        </p>
        <p v-else class="muted small">Log at least 10 results to see a downswing simulation from your own data.</p>
        <details>
          <summary class="small">Recent results ({{ entries.length }})</summary>
          <table class="tbl"><tbody>
            <tr v-for="e in [...entries].reverse().slice(0, 30)" :key="e.id">
              <td>{{ new Date(e.ts).toLocaleDateString() }}</td><td>{{ e.name }}</td>
              <td class="n">{{ money(e.buyIn + e.fee) }}</td><td class="n">{{ e.finish }}/{{ e.players }}</td>
              <td class="n">{{ money(e.prize) }}</td>
              <td><button class="link" @click="remove(e.id)">remove</button></td>
            </tr>
          </tbody></table>
        </details>
      </template>
      <p v-else class="muted small">Add your real tournament results here to see ROI, ITM, average finish and how much of it is variance.</p>
    </section>
  </div>
</template>

<style scoped>
.mtt { display: flex; flex-direction: column; gap: 14px; }
.concept { border-top: 1px solid var(--border); padding: 6px 0; }
.head { background: none; border: 0; padding: 0; text-align: left; color: inherit; cursor: pointer; font-size: 13.5px; line-height: 1.45; }
.tag { font-size: 10px; padding: 1px 6px; border-radius: 4px; background: var(--border); color: var(--muted); margin-right: 4px; }
.more { margin: 6px 0 4px; font-size: 13px; line-height: 1.5; color: var(--text-2); }
.more p { margin: 4px 0; }
.me { background: rgba(255, 255, 255, 0.06); }
.up { color: #7fd99a; }
.down { color: #ff9d6c; }
.link { background: none; border: 0; padding: 0; color: var(--muted); text-decoration: underline; cursor: pointer; font-size: 12px; }
h4 { margin: 12px 0 4px; font-size: 13px; }
</style>
