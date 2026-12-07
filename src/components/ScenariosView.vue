<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGame } from '../composables/useGame'
import { SCENARIOS, TAG_LABEL, pickScenarios } from '../engine/scenarios'
import type { Scenario, ScenarioTag } from '../engine/scenarios'
import ScenarioRunner from './ScenarioRunner.vue'

const g = useGame()
const s = g.settings
const tags = Object.keys(TAG_LABEL) as ScenarioTag[]
const items = ref<Scenario[] | null>(null)
const title = ref('Scenarios')

const stat = (t: ScenarioTag | null) => {
  const list = SCENARIOS.filter((x) => !t || x.tag === t)
  const seen = list.filter((x) => s.scenarios[x.id]).length
  const mastered = list.filter((x) => s.scenarios[x.id]?.last).length
  return { total: list.length, seen, mastered }
}
const missed = computed(() => SCENARIOS.filter((x) => s.scenarios[x.id] && !s.scenarios[x.id]!.last).length)
function run(t: ScenarioTag | null, n: number, weak = false) {
  title.value = t ? TAG_LABEL[t] : weak ? 'Weak spots' : 'Mixed'
  items.value = pickScenarios(t ? [t] : [], n, s.scenarios, Math.random, weak)
}
</script>

<template>
  <div class="scen">
    <ScenarioRunner v-if="items" :items="items" :title="title" @exit="items = null" />
    <template v-else>
      <p class="muted intro">Unusual situations where the right decision is not obvious. Choose the answer (some ask you to tick all that apply), read why, and see how to work it out. Missed scenarios come back first.</p>
      <div class="row">
        <button class="primary" @click="run(null, 10)">Mixed set (10)</button>
        <button :disabled="!missed" @click="run(null, 10, true)">Retry weak spots ({{ missed }})</button>
      </div>
      <div class="grid">
        <article v-for="t in tags" :key="t" class="card-panel topic">
          <h3>{{ TAG_LABEL[t] }}</h3>
          <p class="muted small">{{ stat(t).mastered }} of {{ stat(t).total }} answered correctly last time</p>
          <div class="progress"><i :style="{ width: (stat(t).mastered / stat(t).total) * 100 + '%' }" /></div>
          <button @click="run(t, 6)">Practise</button>
        </article>
      </div>
    </template>
  </div>
</template>

<style scoped>
.scen { display: flex; flex-direction: column; gap: 14px; }
.intro { margin: 0; max-width: 70ch; }
.row { display: flex; gap: 10px; flex-wrap: wrap; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
.topic { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.topic .progress { width: 100%; }
</style>
