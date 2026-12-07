<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMp } from '../composables/useMp'
import { describeAction } from '../engine/game'
import type { Seat } from '../engine/game'
import { STYLES } from '../engine/styles'
import ActionBar from './ActionBar.vue'
import MpReport from './MpReport.vue'
import PlayingCard from './PlayingCard.vue'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const mp = useMp()
const { view, session, status, error } = mp

const name = ref('')
const depth = ref(40)
const botStyle = ref('reg')
const joinCode = ref('')
const copied = ref(false)

onMounted(() => {
  try { name.value = localStorage.getItem('hu-name') ?? '' } catch { /* ignore */ }
  const q = new URLSearchParams(location.search).get('room')
  if (q) joinCode.value = q.toUpperCase()
  if (!view.value) mp.resume()
})
const player = computed(() => name.value.trim() || 'Player')
function remember() {
  try { localStorage.setItem('hu-name', name.value.trim()) } catch { /* ignore */ }
}
function create(bot: string | null) { remember(); mp.create(player.value, depth.value, bot) }
function join() { remember(); mp.join(joinCode.value, player.value) }
const inviteUrl = computed(() => (view.value ? `${location.origin}${location.pathname}?room=${view.value.code}` : ''))
async function copy() {
  try { await navigator.clipboard.writeText(inviteUrl.value); copied.value = true; setTimeout(() => (copied.value = false), 1500) } catch { /* ignore */ }
}

// ---- table
const me = computed<Seat>(() => view.value?.you ?? 0)
const opp = computed<Seat>(() => (1 - me.value) as Seat)
const hand = computed(() => view.value?.hand ?? null)
const bb = computed(() => hand.value?.bb ?? 100)
const f = (chips: number) => { const v = chips / bb.value; return Number.isInteger(v) ? String(v) : v.toFixed(1) }
const myTurn = computed(() => !!view.value?.legal)
const result = computed(() => {
  const h = hand.value
  if (!h?.finished || !h.result) return null
  const r = h.result
  const mine = r.net[me.value] / h.bb
  const won = r.winners.length === 1 && r.winners[0] === me.value
  const split = r.winners.length === 2
  const how = r.reason === 'fold' ? (won ? 'Opponent folded' : 'You folded') : `${r.handNames?.[me.value]} vs ${r.handNames?.[opp.value]}`
  return { text: split ? `Split pot (${how})` : `${won ? 'You win' : 'You lose'} ${Math.abs(mine).toFixed(1)}bb`, how: split ? '' : how, tone: split ? 'even' : won ? 'win' : 'lose' }
})
const myReady = computed(() => !!view.value?.ready[me.value])
const total = computed(() => (view.value ? view.value.net[me.value] / (hand.value?.bb ?? 100) : 0))
const log = computed(() => (hand.value ? hand.value.actions.map((a) => `${a.seat === me.value ? 'You' : view.value!.names[a.seat]} ${describeAction(a, hand.value!.bb)}`) : []))
const pos = (s: Seat) => (hand.value?.button === s ? 'BTN / SB' : 'BB')
function leave() { mp.leave() }
function again() { mp.reset() }
</script>

<template>
  <div class="mp">
    <MpReport v-if="session" :session="session" @again="again" @go="(t) => emit('go', t)" />

    <!-- lobby -->
    <template v-else-if="!view">
      <p class="muted intro">Play a friend head-to-head over the internet, or practise against a bot. After the session the app analyses both players' decisions and leaks.</p>
      <div class="status small" :class="status"><i /> {{ status === 'open' ? 'Connected' : status === 'connecting' ? 'Connecting…' : status === 'closed' ? 'Disconnected' : 'Not connected yet' }}</div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <section class="card-panel lobby">
        <label class="field">Your name<input v-model="name" maxlength="20" placeholder="Player" autocomplete="nickname" /></label>
        <label class="field">Starting stack
          <select v-model.number="depth"><option v-for="d in [20, 30, 40, 50, 75, 100, 150, 200]" :key="d" :value="d">{{ d }} big blinds</option></select>
        </label>
        <p class="small muted">Stacks reset to this depth every hand (cash style). Blinds are 0.5 / 1.</p>
      </section>
      <div class="cols">
        <section class="card-panel">
          <h3>Play a friend</h3>
          <p class="muted small">Create a room and send the link. The first hand starts as soon as they join.</p>
          <button class="primary" @click="create(null)">Create room</button>
          <hr />
          <label class="field">Have a code?<input v-model="joinCode" maxlength="8" placeholder="ABCDE" style="text-transform: uppercase" @keyup.enter="join" /></label>
          <button :disabled="joinCode.trim().length < 3" @click="join">Join room</button>
        </section>
        <section class="card-panel">
          <h3>Practice against a bot</h3>
          <p class="muted small">Same room, same end-of-session report. Choose how the bot plays.</p>
          <label class="field">Bot style<select v-model="botStyle"><option v-for="s in STYLES" :key="s.id" :value="s.id">{{ s.name }}</option></select></label>
          <button class="primary" @click="create(botStyle)">Start vs bot</button>
          <p class="small muted">Prefer to play offline? The <a href="#" @click.prevent="emit('go', 'table')">Table</a> works without a server and coaches you live.</p>
        </section>
      </div>
    </template>

    <!-- waiting for the second player -->
    <section v-else-if="view.waiting" class="card-panel wait">
      <h2>Waiting for your opponent</h2>
      <p class="muted">Send them this link, or the code:</p>
      <div class="code">{{ view.code }}</div>
      <div class="row"><input readonly :value="inviteUrl" aria-label="Invite link" @focus="($event.target as HTMLInputElement).select()" /><button @click="copy">{{ copied ? 'Copied' : 'Copy link' }}</button></div>
      <button class="link" @click="leave">Cancel</button>
    </section>

    <!-- table -->
    <template v-else-if="hand">
      <div class="bar">
        <span class="small muted">Room {{ view.code }} · hand {{ hand.handNo }} · {{ view.depthBB }}bb</span>
        <span class="small" :class="total >= 0 ? 'pos' : 'neg'">Session: {{ total >= 0 ? '+' : '' }}{{ total.toFixed(1) }}bb</span>
        <span class="grow" />
        <button class="primary small-btn" :disabled="view.handsPlayed === 0" title="End the session and see the analysis" @click="mp.end()">End and analyse</button>
        <button class="small-btn" @click="leave">Leave</button>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>

      <section class="felt">
        <div class="seat top" :class="{ act: hand.toAct === opp }">
          <div class="who"><i class="dot" :class="{ on: view.online[opp] }" />{{ view.names[opp] }} <span class="pos">{{ pos(opp) }}</span></div>
          <div class="cards">
            <template v-if="hand.players[opp].folded"><span class="muted small">folded</span></template>
            <template v-else-if="hand.players[opp].hole"><PlayingCard :card="hand.players[opp].hole![0]" /><PlayingCard :card="hand.players[opp].hole![1]" /></template>
            <template v-else><PlayingCard face-down /><PlayingCard face-down /></template>
          </div>
          <div class="stack">{{ f(hand.players[opp].stack) }}bb<span v-if="hand.players[opp].bet" class="bet">bet {{ f(hand.players[opp].bet) }}</span></div>
        </div>

        <div class="mid">
          <div class="board"><PlayingCard v-for="i in 5" :key="i" :card="hand.board[i - 1] ?? null" :face-down="hand.board[i - 1] === undefined" /></div>
          <div class="pot">Pot {{ f(hand.pot) }}bb</div>
        </div>

        <div class="seat bottom" :class="{ act: myTurn }">
          <div class="stack">{{ f(hand.players[me].stack) }}bb<span v-if="hand.players[me].bet" class="bet">bet {{ f(hand.players[me].bet) }}</span></div>
          <div class="cards"><PlayingCard v-if="hand.players[me].hole" :card="hand.players[me].hole![0]" /><PlayingCard v-if="hand.players[me].hole" :card="hand.players[me].hole![1]" /></div>
          <div class="who">{{ view.names[me] }} (you) <span class="pos">{{ pos(me) }}</span></div>
        </div>
      </section>

      <section v-if="result" class="card-panel res" :class="result.tone">
        <div><b>{{ result.text }}</b> <span class="muted small">{{ result.how }}</span></div>
        <div class="row">
          <button v-if="!myReady" class="primary" @click="mp.ready()">Next hand</button>
          <span v-else class="muted small">{{ view.bot ? 'Dealing…' : 'Waiting for opponent…' }}</span>
        </div>
      </section>
      <section v-else-if="view.legal" class="card-panel act">
        <ActionBar :legal="view.legal" :bb="hand.bb" :street="hand.street" :current-bet="hand.currentBet" :hero-bet="hand.players[me].bet" @act="mp.act" />
      </section>
      <section v-else class="card-panel act"><p class="muted">{{ view.online[opp] ? `Waiting for ${view.names[opp]}…` : `${view.names[opp]} disconnected. The hand resumes when they reconnect, or end the session.` }}</p></section>

      <details class="log"><summary class="small muted">Action log</summary><ol class="small"><li v-for="(l, i) in log" :key="i">{{ l }}</li></ol></details>
    </template>
  </div>
</template>

<style scoped>
.mp { display: flex; flex-direction: column; gap: 14px; max-width: 900px; }
.intro { margin: 0; max-width: 70ch; }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.cols .card-panel { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.lobby { display: flex; gap: 16px; flex-wrap: wrap; align-items: flex-end; }
.field { display: grid; gap: 4px; font-size: 13px; color: var(--muted); }
.field input, .field select { min-width: 190px; }
hr { width: 100%; border: 0; border-top: 1px solid var(--border); margin: 4px 0; }
.status { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); }
.status i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.status.open i { background: var(--good); } .status.connecting i { background: var(--warn); } .status.closed i { background: var(--blunder); }
.err { color: var(--blunder); margin: 0; }
.wait { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.code { font-size: 38px; font-weight: 700; letter-spacing: 0.25em; color: var(--accent); }
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.row input { min-width: 280px; }
.link { background: none; border: 0; color: var(--muted); padding: 0; cursor: pointer; }
.bar { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
.grow { flex: 1; }
.small-btn { padding: 5px 12px; font-size: 13px; }
.pos { color: var(--good); } .neg { color: var(--blunder); }
.felt { background: radial-gradient(ellipse at center, var(--felt-1), var(--felt-2)); border-radius: 28px; padding: 18px 16px; display: grid; gap: 14px; color: #fff; border: 6px solid #1b2a35; box-shadow: var(--shadow); }
.seat { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px; border-radius: 14px; }
.seat.act { outline: 2px solid var(--accent); }
.who { font-weight: 600; display: flex; align-items: center; gap: 8px; }
.who .pos { font-size: 11px; color: #bde8cf; font-weight: 500; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #777; } .dot.on { background: #4ade80; }
.cards { display: flex; gap: 6px; min-height: 84px; align-items: center; --card-w: 56px; --card-h: 80px; }
.stack { font-size: 14px; display: flex; gap: 10px; align-items: center; }
.bet { background: rgba(0, 0, 0, 0.35); padding: 2px 8px; border-radius: 999px; font-size: 12px; }
.mid { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.board { display: flex; gap: 6px; --card-w: 56px; --card-h: 80px; }
.pot { background: rgba(0, 0, 0, 0.35); padding: 3px 14px; border-radius: 999px; font-weight: 600; }
.res { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.res.win { border-color: var(--good); } .res.lose { border-color: var(--blunder); }
.log ol { margin: 6px 0 0; padding-left: 20px; }
@media (max-width: 520px) { .cards, .board { --card-w: 44px; --card-h: 64px; } .code { font-size: 30px; } .row input { min-width: 0; flex: 1; } }
</style>
