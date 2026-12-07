<script setup lang="ts">
import { ref } from 'vue'
import { DEPTH_PRESETS, useGame } from '../composables/useGame'
import { STYLES, getStyle } from '../engine/styles'

const g = useGame()
const s = g.settings
const message = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

function exportHands() {
  const blob = new Blob([JSON.stringify(g.records.value)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `poker-hu-hands-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

async function onImport(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const n = await g.importFromJSON(await file.text())
    message.value = `Imported ${n} hands.`
  } catch (err) {
    message.value = `Import failed: ${err instanceof Error ? err.message : String(err)}`
  }
  if (fileInput.value) fileInput.value.value = ''
}

async function wipe() {
  if (window.confirm('Delete ALL saved hands and stats? This cannot be undone.')) {
    await g.resetAll()
    message.value = 'All data deleted.'
  }
}

function applyDepth() {
  if (s.gameMode === 'match') g.newMatch()
}
</script>

<template>
  <div class="settings">
    <section class="card-panel">
      <h3>Game</h3>
      <label class="field">
        <span>Format</span>
        <select v-model="s.gameMode" @change="g.newMatch()">
          <option value="cash">Cash game - stacks reset to the chosen depth every hand</option>
          <option value="match">Tournament (freezeout) - stacks carry over, blinds rise</option>
        </select>
      </label>
      <label class="field">
        <span>Starting stack depth</span>
        <select v-model.number="s.depthBB" :disabled="s.randomDepth && s.gameMode === 'cash'" @change="applyDepth">
          <option v-for="d in DEPTH_PRESETS" :key="d" :value="d">{{ d }} bb{{ d === 100 ? ' (standard)' : d <= 20 ? ' (push/fold)' : '' }}</option>
        </select>
      </label>
      <label v-if="s.gameMode === 'cash'" class="check">
        <input type="checkbox" v-model="s.randomDepth" />
        Vary the depth every hand (20-200bb)
      </label>
      <label v-if="s.gameMode === 'match'" class="field">
        <span>Blinds go up every</span>
        <select v-model.number="s.matchBlindHands">
          <option :value="5">5 hands (turbo)</option>
          <option :value="10">10 hands</option>
          <option :value="20">20 hands</option>
          <option :value="40">40 hands (slow)</option>
        </select>
      </label>
      <label v-if="s.gameMode === 'match'" class="field">
        <span>Prize structure</span>
        <select v-model="s.prizeSplit">
          <option value="wta">Winner takes all (100 / 0)</option>
          <option value="70-30">70 / 30</option>
          <option value="60-40">60 / 40</option>
        </select>
      </label>
      <p class="muted small">Depth changes apply from the next hand. In a match, changing the depth restarts the match.</p>
    </section>

    <section class="card-panel">
      <h3>Opponent</h3>
      <label class="field">
        <span>Style</span>
        <select v-model="s.styleId">
          <option v-for="st in STYLES" :key="st.id" :value="st.id">{{ st.name }}</option>
        </select>
      </label>
      <p class="small">{{ getStyle(s.styleId).blurb }}</p>
      <p class="small tip">How to beat it: {{ getStyle(s.styleId).exploit }}</p>
    </section>

    <section class="card-panel">
      <h3>Coaching</h3>
      <label class="check">
        <input type="checkbox" v-model="s.hints" />
        Show a hint automatically at every decision (turn off to practise "blind" - you still get feedback after each action)
      </label>
      <label class="check">
        <input type="checkbox" v-model="s.autoDeal" />
        Deal the next hand automatically
      </label>
    </section>

    <section class="card-panel">
      <h3>Claude AI review (optional)</h3>
      <p class="muted small">
        The Stats page can send your session to Claude for written coaching. This calls the Anthropic API directly from your browser,
        so the key is stored only in this browser's local storage and usage is billed to your own account. Leave it empty to use
        the copy-and-paste prompt instead.
      </p>
      <label class="field">
        <span>API key</span>
        <input type="password" v-model="s.apiKey" placeholder="sk-ant-..." autocomplete="off" />
      </label>
      <label class="field">
        <span>Model</span>
        <input type="text" v-model="s.apiModel" />
      </label>
    </section>

    <section class="card-panel">
      <h3>Your data</h3>
      <p class="muted small">{{ g.records.value.length }} hands are saved in this browser (IndexedDB).</p>
      <div class="btns">
        <button @click="exportHands" :disabled="!g.records.value.length">Export hands (JSON)</button>
        <button @click="fileInput?.click()">Import hands</button>
        <button class="danger" @click="wipe">Delete all data</button>
        <input ref="fileInput" type="file" accept="application/json" hidden @change="onImport" />
      </div>
      <p v-if="message" class="small">{{ message }}</p>
    </section>
  </div>
</template>

<style scoped>
.settings {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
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
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
  font-size: 13px;
}
.field span {
  color: var(--muted);
}
.check {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin-bottom: 12px;
  font-size: 14px;
}
.small {
  font-size: 12px;
}
.tip {
  color: var(--accent);
}
.btns {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
</style>
