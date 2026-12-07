<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BET_REFERENCE, MATCHUPS, OUTS_REFERENCE, alpha, bluffShare, evBet, evCall, geometricFraction, hitChance,
  bubbleFactor, handsToBlindOut, icmEquities, icmRequiredEquity, impliedOddsNeeded, mRatio, mdf, potOddsRatio, requiredEquity, ruleOfFourAndTwo, spr,
} from '../engine/calc'
import ChecklistPanel from './ChecklistPanel.vue'
import HandExplorer from './HandExplorer.vue'

const pc = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`
const n2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '-')

// ---- tournament: ICM and M
const icmStacks = ref<[number, number, number]>([5000, 3000, 2000])
const icmPrizes = [50, 30, 20]
const icmNow = computed(() => icmEquities(icmStacks.value, icmPrizes))
const icmRisk = ref(1500) // chips hero (stack 1) calls for, vs villain (stack 2) who has it covered
const icmEq = computed(() => {
  const [a, b, c] = icmStacks.value
  const r = Math.min(icmRisk.value, a, b)
  const win = icmEquities([a + r, b - r, c], icmPrizes)[0]!
  const lose = icmEquities([a - r, b + r, c], icmPrizes)[0]!
  const now = icmNow.value[0]!
  return { win, lose, now, need: icmRequiredEquity(win, lose, now), bubble: bubbleFactor(win, lose, now), chipNeed: r / (2 * r) }
})
const mStack = ref(3000)
const mSb = ref(150)
const mBb = ref(300)
const mVal = computed(() => mRatio(mStack.value, mSb.value, mBb.value))
const mHands = computed(() => handsToBlindOut(mStack.value, mSb.value, mBb.value))

// ---- 1. pot odds
const pot1 = ref(10) // pot BEFORE villain's bet
const bet1 = ref(5)
const eq1 = ref(30)
const potNow = computed(() => pot1.value + bet1.value)
const req1 = computed(() => requiredEquity(potNow.value, bet1.value))
const ev1 = computed(() => evCall(eq1.value / 100, potNow.value, bet1.value))
const implied = computed(() => impliedOddsNeeded(potNow.value, bet1.value, eq1.value / 100))

// ---- 2. outs
const outs2 = ref(9)
const street2 = ref<'flop' | 'turn'>('flop')
const cards2 = computed<1 | 2>(() => (street2.value === 'flop' ? 2 : 1))
const unseen2 = computed(() => (street2.value === 'flop' ? 47 : 46))
const rule2 = computed(() => ruleOfFourAndTwo(outs2.value, cards2.value))
const exact2 = computed(() => hitChance(outs2.value, unseen2.value, cards2.value) * 100)

// ---- 3. bluffing / defending
const pot3 = ref(10)
const bet3 = ref(7)
const fold3 = ref(55)
const eqCalled3 = ref(20)
const alpha3 = computed(() => alpha(pot3.value, bet3.value))
const mdf3 = computed(() => mdf(pot3.value, bet3.value))
const frac3 = computed(() => bet3.value / pot3.value)
const share3 = computed(() => bluffShare(frac3.value))
const ev3 = computed(() => evBet(fold3.value / 100, eqCalled3.value / 100, pot3.value, bet3.value))

// ---- 4. SPR / sizing
const stack4 = ref(100)
const pot4 = ref(6)
const streets4 = ref(3)
const spr4 = computed(() => spr(stack4.value, pot4.value))
const geo4 = computed(() => geometricFraction(spr4.value, streets4.value))
const commit = computed(() => {
  const s = spr4.value
  if (s <= 3) return 'Low SPR: top pair and better is usually happy to commit; draws and overpairs get it in.'
  if (s <= 6) return 'Medium SPR: strong top pair+ can stack off against a single bettor; weaker pairs prefer to control the pot.'
  if (s <= 13) return 'High SPR: you need two pair or better (or a big draw) to stack off; one pair is a bluff-catcher.'
  return 'Very high SPR: only the nuts or near-nuts want all the chips in. Play for implied odds and avoid bloating the pot with one pair.'
})

const pairMatchups = MATCHUPS
</script>

<template>
  <div class="learn">
    <p class="intro muted">
      Everything here is arithmetic you can do in your head at the table. Change the numbers and the formulas update, and
      every coach hint shows the same steps with the numbers from your hand. Amounts can be in any unit (bb or chips) as long as you stay consistent.
    </p>

    <div class="grid">
      <!-- POT ODDS -->
      <section class="card-panel">
        <h3>1. Pot odds and EV of a call</h3>
        <div class="inputs">
          <label>Pot before the bet<input type="number" v-model.number="pot1" min="0" step="0.5" /></label>
          <label>Villain bets<input type="number" v-model.number="bet1" min="0.1" step="0.5" /></label>
          <label>Your equity %<input type="number" v-model.number="eq1" min="0" max="100" step="1" /></label>
        </div>
        <ol class="calc">
          <li>Pot now = {{ pot1 }} + {{ bet1 }} = <b>{{ potNow }}</b></li>
          <li>Pot after you call = {{ potNow }} + {{ bet1 }} = <b>{{ potNow + bet1 }}</b></li>
          <li>Pot odds = {{ potNow }} to {{ bet1 }} = <b>{{ n2(potOddsRatio(potNow, bet1)) }} to 1</b></li>
          <li>Break-even equity = {{ bet1 }} ÷ {{ potNow + bet1 }} = <b>{{ pc(req1, 1) }}</b></li>
          <li>
            EV(call) = {{ eq1 }}% × {{ potNow + bet1 }} − {{ bet1 }} =
            <b :class="ev1 >= 0 ? 'pos' : 'neg'">{{ ev1 >= 0 ? '+' : '' }}{{ n2(ev1) }}</b>
            <span class="muted"> → {{ ev1 >= 0 ? 'call' : 'fold, unless implied odds help' }}</span>
          </li>
          <li v-if="ev1 < 0">
            Implied odds: you need to win about <b>{{ n2(implied) }}</b> more on later streets for this call to break even.
          </li>
        </ol>
        <p class="tip">Shortcut: required equity = bet ÷ (pot before + 2 × bet).</p>
      </section>

      <!-- OUTS -->
      <section class="card-panel">
        <h3>2. Outs and the rule of 4 and 2</h3>
        <div class="inputs">
          <label>Outs<input type="number" v-model.number="outs2" min="0" max="25" /></label>
          <label>
            Street
            <select v-model="street2">
              <option value="flop">Flop (two cards to come)</option>
              <option value="turn">Turn (one card to come)</option>
            </select>
          </label>
        </div>
        <ol class="calc">
          <li>Unseen cards: <b>{{ unseen2 }}</b> (52 − your 2 − {{ street2 === 'flop' ? 3 : 4 }} on the board)</li>
          <li>
            Rule: {{ outs2 }} × {{ cards2 === 2 ? 4 : 2 }}<template v-if="cards2 === 2 && outs2 > 8"> − {{ outs2 - 8 }} (big-draw correction)</template> =
            <b>{{ rule2 }}%</b>
          </li>
          <li>
            Exact: <template v-if="cards2 === 2">1 − ({{ unseen2 - outs2 }}/{{ unseen2 }}) × ({{ unseen2 - 1 - outs2 }}/{{ unseen2 - 1 }})</template>
            <template v-else>{{ outs2 }}/{{ unseen2 }}</template> = <b>{{ exact2.toFixed(1) }}%</b>
          </li>
        </ol>
        <table class="ref">
          <thead><tr><th>Draw</th><th>Outs</th><th>Flop→river</th><th>Turn→river</th></tr></thead>
          <tbody>
            <tr v-for="r in OUTS_REFERENCE" :key="r.draw">
              <td>{{ r.draw }}</td>
              <td class="n">{{ r.outs }}</td>
              <td class="n">{{ (hitChance(r.outs, 47, 2) * 100).toFixed(0) }}%</td>
              <td class="n">{{ (hitChance(r.outs, 46, 1) * 100).toFixed(0) }}%</td>
            </tr>
          </tbody>
        </table>
        <p class="tip">Only count outs that make you the best hand. A card that completes your draw but also helps villain is a "dirty" out: count it as half.</p>
      </section>

      <!-- BLUFF / MDF -->
      <section class="card-panel">
        <h3>3. Bluffing, defending, and bet sizing</h3>
        <div class="inputs">
          <label>Pot before your bet<input type="number" v-model.number="pot3" min="0.5" step="0.5" /></label>
          <label>Your bet<input type="number" v-model.number="bet3" min="0.1" step="0.5" /></label>
          <label>Villain folds %<input type="number" v-model.number="fold3" min="0" max="100" /></label>
          <label>Your equity when called %<input type="number" v-model.number="eqCalled3" min="0" max="100" /></label>
        </div>
        <ol class="calc">
          <li>Bet size = {{ bet3 }} ÷ {{ pot3 }} = <b>{{ pc(frac3) }}</b> of the pot</li>
          <li>Bluff breaks even if villain folds ≥ {{ bet3 }} ÷ ({{ pot3 }} + {{ bet3 }}) = <b>{{ pc(alpha3, 1) }}</b> (alpha)</li>
          <li>Villain must defend ≥ {{ pot3 }} ÷ ({{ pot3 }} + {{ bet3 }}) = <b>{{ pc(mdf3, 1) }}</b> (minimum defence frequency)</li>
          <li>Balanced betting range: about <b>{{ pc(share3, 0) }}</b> bluffs, the rest value</li>
          <li>
            EV(bet) = {{ fold3 }}% × {{ pot3 }} + {{ 100 - fold3 }}% × ({{ eqCalled3 }}% × {{ pot3 + 2 * bet3 }} − {{ bet3 }}) =
            <b :class="ev3 >= 0 ? 'pos' : 'neg'">{{ ev3 >= 0 ? '+' : '' }}{{ n2(ev3) }}</b>
          </li>
        </ol>
        <table class="ref">
          <thead><tr><th>Bet size</th><th>Caller needs</th><th>Bluff needs folds</th><th>Defend (MDF)</th></tr></thead>
          <tbody>
            <tr v-for="r in BET_REFERENCE" :key="r.size">
              <td>{{ r.size }}</td>
              <td class="n">{{ pc(requiredEquity(1 + r.fraction, r.fraction)) }}</td>
              <td class="n">{{ pc(alpha(1, r.fraction)) }}</td>
              <td class="n">{{ pc(mdf(1, r.fraction)) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- SPR -->
      <section class="card-panel">
        <h3>4. Stack-to-pot ratio and geometric sizing</h3>
        <div class="inputs">
          <label>Effective stack behind<input type="number" v-model.number="stack4" min="1" /></label>
          <label>Pot<input type="number" v-model.number="pot4" min="0.5" step="0.5" /></label>
          <label>Streets left to bet<input type="number" v-model.number="streets4" min="1" max="3" /></label>
        </div>
        <ol class="calc">
          <li>SPR = {{ stack4 }} ÷ {{ pot4 }} = <b>{{ n2(spr4) }}</b></li>
          <li>
            To get all the chips in by the river with equal bets: f = ((1 + 2 × {{ n2(spr4) }})<sup>1/{{ streets4 }}</sup> − 1) ÷ 2 =
            <b>{{ pc(geo4, 0) }} of the pot</b> each street
          </li>
        </ol>
        <p>{{ commit }}</p>
        <p class="tip">Why it matters: the pot size you build on the flop decides which hands you can afford to stack off with later.</p>
      </section>
    </div>

    <section class="card-panel">
      <h3>5. Tournament maths: ICM and M-ratio</h3>
      <p class="muted small">Heads-up the prize is linear in chips, so ICM only changes decisions with 3+ players. This three-handed example shows the bubble effect.</p>
      <div class="inputs">
        <label>Your stack<input type="number" v-model.number="icmStacks[0]" min="1" /></label>
        <label>Villain A<input type="number" v-model.number="icmStacks[1]" min="1" /></label>
        <label>Villain B<input type="number" v-model.number="icmStacks[2]" min="1" /></label>
        <label>Chips you call<input type="number" v-model.number="icmRisk" min="1" /></label>
      </div>
      <ol class="calc">
        <li>Prizes 50 / 30 / 20. Your prize equity now = <b>{{ n2(icmEq.now) }}</b> (each player's chance of 1st is their chip share, then the rest are ranked among the remaining chips).</li>
        <li>If you call and win: <b>{{ n2(icmEq.win) }}</b>. If you call and lose: <b>{{ n2(icmEq.lose) }}</b>.</li>
        <li>Equity needed = (now − lose) ÷ (win − lose) = <b>{{ pc(icmEq.need, 0) }}</b>, versus {{ pc(icmEq.chipNeed, 0) }} in a plain chip-EV coin flip for equal stakes.</li>
        <li>Bubble factor = what you lose ÷ what you gain = <b>{{ n2(icmEq.bubble) }}</b> (1.0 means chips count the same everywhere).</li>
      </ol>
      <h4>M-ratio and the blind clock</h4>
      <div class="inputs">
        <label>Stack<input type="number" v-model.number="mStack" min="1" /></label>
        <label>Small blind<input type="number" v-model.number="mSb" min="1" /></label>
        <label>Big blind<input type="number" v-model.number="mBb" min="1" /></label>
      </div>
      <ol class="calc">
        <li>M = stack ÷ (SB + BB) = {{ mStack }} ÷ {{ mSb + mBb }} = <b>{{ n2(mVal) }}</b> rounds of blinds.</li>
        <li>Heads-up the blinds cost (SB + BB) ÷ 2 per hand, so you can fold about <b>{{ n2(mHands) }}</b> hands before you are blinded out.</li>
      </ol>
      <p class="tip">Memory aid (PROFIT, F = Format): M above 20 play normally, 10-20 widen the shoving range, 5-10 push or fold, under 5 any decent hand goes in.</p>
    </section>

    <section class="card-panel">
      <h3>Hand strength explorer: where does my hand rank, and how do I work it out?</h3>
      <HandExplorer />
    </section>

    <section class="card-panel">
      <h3>Before every play: the 10-point checklist</h3>
      <ChecklistPanel :analysis="null" />
    </section>

    <section class="card-panel">
      <h3>PROFIT: the six questions for every decision</h3>
      <ol>
        <li><b>P</b>osition &amp; stacks: who acts last, how deep?</li>
        <li><b>R</b>ange: what does he have, where is my hand in my range?</li>
        <li><b>O</b>dds &amp; math: price vs equity (call ÷ pot after call).</li>
        <li><b>F</b>ormat: cash chip EV, or tournament stack zone / blinds / ICM?</li>
        <li><b>I</b>nsight: how does this opponent deviate, and how do I exploit it?</li>
        <li><b>T</b>actics: action, size, and the if-then plan for the next street.</li>
      </ol>
    </section>

    <section class="card-panel">
      <h3>Memorize these preflop matchups</h3>
      <table class="ref wide">
        <thead><tr><th>Matchup</th><th>Example</th><th>First hand's equity</th></tr></thead>
        <tbody>
          <tr v-for="m in pairMatchups" :key="m.name">
            <td>{{ m.name }}</td><td>{{ m.example }}</td><td class="n">≈ {{ m.equity }}%</td>
          </tr>
        </tbody>
      </table>
      <p class="tip">Counting combos: pairs have 6, suited hands 4, offsuit hands 12. Each card of a rank you hold removes combos: holding an ace leaves 3 aces for AA (3 combos instead of 6) and removes 25% of all AK combos.</p>
    </section>

    <section class="card-panel">
      <h3>What strong players do that casual players don't</h3>
      <dl class="gloss">
        <dt>Think in ranges, not hands</dt>
        <dd>Ask "what does villain's whole range look like here, and where does my hand rank inside MY range?" rather than "what does he have?". The coach shows both ranges narrowing street by street.</dd>
        <dt>Range advantage and nuts advantage</dt>
        <dd>When your range has more equity on a board (range advantage) you can bet often and small. When you hold more of the very strongest hands (nuts advantage) you can bet big and polarized. The coach computes both.</dd>
        <dt>Bucket your hands</dt>
        <dd>Every hand is value (bet), bluff-catcher (check/call), or air/draw (check/fold/bluff). Decide the bucket first, then the size.</dd>
        <dt>Blockers</dt>
        <dd>Holding a card that villain needs for his strong hands makes his bet more likely to be a bluff, so bluff-catch more. Blocking his bluffs does the opposite: fold more, because fewer bluffs remain.</dd>
        <dt>Size by board texture and SPR</dt>
        <dd>Dry boards: small bets with a wide range. Wet boards: larger bets to charge draws. Plan the sizes so the geometric bet leaves a natural all-in on the river.</dd>
        <dt>Mixed strategies</dt>
        <dd>When two actions have nearly equal EV, strong players mix them with set frequencies so they cannot be exploited. If the coach says a spot is close, either action is fine; just do not always do the same one.</dd>
        <dt>Exploit first, balance second</dt>
        <dd>Against a player with a clear leak (folds too much, calls too much) deviate from balanced play in the direction that wins the most. The opponent notes in the range viewer list the deviations.</dd>
        <dt>Realization of equity</dt>
        <dd>Position and playability decide how much of your raw equity you actually win. Out of position, discount your equity by roughly 10%; suited connected hands realize more than offsuit gappers.</dd>
        <dt>Review the line, not the result</dt>
        <dd>A good decision can lose and a bad one can win. Judge by EV (the coach's EV loss and the all-in EV line), not by whether the hand won.</dd>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.learn {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.intro {
  margin: 0;
  max-width: 820px;
  line-height: 1.55;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
  gap: 16px;
  align-items: start;
}
h3 {
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin-bottom: 12px;
}
.inputs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}
.inputs label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--muted);
}
.inputs input,
.inputs select {
  width: 110px;
}
.inputs select {
  width: 200px;
}
.calc {
  margin: 0 0 10px;
  padding-left: 20px;
  line-height: 1.8;
  font-size: 14px;
}
.tip {
  font-size: 13px;
  color: var(--accent);
  margin: 8px 0 0;
}
.ref {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-top: 8px;
}
.ref th {
  text-align: left;
  color: var(--muted);
  font-weight: 600;
}
.ref th,
.ref td {
  padding: 4px 6px;
  border-bottom: 1px solid var(--border);
}
.n {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.gloss dt {
  font-weight: 700;
  margin-top: 12px;
}
.gloss dd {
  margin: 3px 0 0;
  color: var(--text-2);
  line-height: 1.55;
  font-size: 14px;
  max-width: 900px;
}
</style>
