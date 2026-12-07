<script setup lang="ts">
import { ref } from 'vue'
import { CASH_LEAKS, CASH_PLAN, CASH_STATS, COMMON_ERRORS, MTT_LEAKS, MTT_PLAN, MTT_STATS } from '../engine/microGuide'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const fmt = ref<'cash' | 'mtt'>('cash')
const OPEN: [string, string, string][] = [['UTG', '16%', 'Pairs, strong aces, suited broadways'], ['Hijack', '20%', 'Adds more suited broadways and small pairs'], ['Cutoff', '27%', 'Adds suited aces and suited connectors'], ['Button', '44%', 'Almost every suited hand and many offsuit broadways'], ['Small blind', '40%', 'Raise or fold; do not limp']]
</script>

<template>
  <div class="mg">
    <div class="modes" role="tablist"><button :class="{ on: fmt === 'cash' }" @click="fmt = 'cash'">6-max cash</button><button :class="{ on: fmt === 'mtt' }" @click="fmt = 'mtt'">6-max tournaments</button></div>
    <p class="muted small intro">Beating micro stakes is mostly about three things: a sound baseline, punishing the common mistakes below, and not making them yourself. These are tendencies of typical micro-stakes players, so confirm with your own data before relying on one against a specific opponent. No guide can promise results; volume, review and bankroll discipline decide that.</p>

    <section class="card-panel">
      <h3>1. Opening ranges by position (cash, 100bb)</h3>
      <table class="t"><thead><tr><th>Seat</th><th>Open</th><th>Roughly</th></tr></thead><tbody><tr v-for="r in OPEN" :key="r[0]"><td><b>{{ r[0] }}</b></td><td>{{ r[1] }}</td><td>{{ r[2] }}</td></tr></tbody></table>
      <button class="small-btn" @click="emit('go', 'ranges')">See and paint them in Ranges</button>
    </section>

    <section class="card-panel">
      <h3>2. Where the money comes from</h3>
      <ul class="leaks"><li v-for="l in fmt === 'cash' ? CASH_LEAKS : MTT_LEAKS" :key="l.title">
        <h4>{{ l.title }}</h4>
        <p><b>Why it is a mistake:</b> {{ l.why }}</p>
        <p><b>Your adjustment:</b> {{ l.fix }}</p>
        <p v-if="l.check" class="muted small"><b>How to check:</b> {{ l.check }}</p>
      </li></ul>
    </section>

    <section class="card-panel">
      <h3>3. Game plan</h3>
      <div v-for="p in fmt === 'cash' ? CASH_PLAN : MTT_PLAN" :key="p.title" class="plan"><h4>{{ p.title }}</h4><ul><li v-for="x in p.points" :key="x">{{ x }}</li></ul></div>
    </section>

    <section class="card-panel">
      <h3>{{ fmt === 'cash' ? '4. Numbers to track' : '4. Bankroll and review' }}</h3>
      <table class="t"><thead><tr><th>Stat</th><th>Target</th><th>Note</th></tr></thead><tbody><tr v-for="r in fmt === 'cash' ? CASH_STATS : MTT_STATS" :key="r.stat"><td><b>{{ r.stat }}</b></td><td>{{ r.target }}</td><td class="muted">{{ r.note }}</td></tr></tbody></table>
      <p v-if="fmt === 'cash'" class="small muted">Typical bankroll guidance for cash is 20 to 30 buy-ins for the level you play.</p>
    </section>

    <section class="card-panel">
      <h3>5. Mistakes to avoid</h3>
      <ul class="plain"><li v-for="e in COMMON_ERRORS" :key="e">{{ e }}</li></ul>
      <div class="row"><button class="small-btn" @click="emit('go', 'ranges')">Ranges</button><button class="small-btn" @click="emit('go', 'plan')">30-day plan</button><button class="small-btn" @click="emit('go', 'labs')">Tournament labs</button><button class="small-btn" @click="emit('go', 'study')">Review my leaks</button></div>
    </section>
  </div>
</template>

<style scoped>
.mg { display: grid; gap: 14px; max-width: 900px; }
.intro { max-width: 75ch; line-height: 1.55; margin: 0; }
.t { width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 10px; }
.t th, .t td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
.t th { font-size: 11px; text-transform: uppercase; color: var(--muted); }
.leaks, .plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
.leaks li { border-top: 1px solid var(--border); padding-top: 12px; }
.leaks h4, .plan h4 { margin: 0 0 6px; font-size: 15px; }
.leaks p { margin: 4px 0; line-height: 1.55; max-width: 75ch; }
.plan ul { margin: 0 0 12px; padding-left: 20px; display: grid; gap: 6px; line-height: 1.55; }
.plain li { line-height: 1.5; }
.row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
.small-btn { padding: 5px 12px; font-size: 13px; }
</style>
