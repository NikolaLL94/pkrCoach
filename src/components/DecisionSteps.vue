<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Analysis } from '../engine/coach'
import { buildSteps } from '../engine/decision'
import type { DecisionKey } from '../engine/howto'

const props = defineProps<{ analysis: Analysis }>()
const steps = computed(() => buildSteps(props.analysis))
const active = ref<DecisionKey>('P')
const cur = computed(() => steps.value.find((s) => s.key === active.value) ?? steps.value[0]!)
</script>

<template>
  <div class="profit">
    <p class="mnemonic">
      <b>PROFIT</b> - ask these six questions in order on every decision.
    </p>
    <div class="tabs" role="tablist">
      <button
        v-for="s in steps"
        :key="s.key"
        role="tab"
        :class="{ on: s.key === active, empty: !s.items.length }"
        :aria-selected="s.key === active"
        :title="s.name"
        @click="active = s.key"
      >
        <span class="l">{{ s.key }}</span>
        <span class="w">{{ s.letterWord }}</span>
      </button>
    </div>
    <div class="body">
      <h4>{{ cur.name }}</h4>
      <p class="ask"><b>Ask:</b> {{ cur.ask }}</p>
      <p class="tip"><b>Remember:</b> {{ cur.tip }}</p>
      <p class="take"><b>This hand:</b> {{ cur.takeaway }}</p>
      <ol v-if="cur.items.length" class="items">
        <li v-for="(it, i) in cur.items" :key="i">
          <div class="st">{{ it.title }}</div>
          <div class="tx">{{ it.text }}</div>
        </li>
      </ol>
      <p v-else class="muted small">Nothing extra for this section in this spot.</p>
    </div>
  </div>
</template>

<style scoped>
.profit { display: flex; flex-direction: column; gap: 8px; }
.mnemonic { margin: 0; font-size: 13px; color: var(--muted); }
.tabs { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; }
.tabs button { display: flex; flex-direction: column; align-items: center; padding: 4px 2px; line-height: 1.1; }
.tabs .l { font-weight: 800; font-size: 16px; }
.tabs .w { font-size: 10px; }
.tabs .on { background: var(--accent); color: #0b1620; }
.tabs .empty { opacity: 0.55; }
h4 { margin: 4px 0; font-size: 14px; }
.ask, .tip, .take { margin: 3px 0; font-size: 13px; line-height: 1.45; }
.take { color: var(--accent); }
.items { margin: 6px 0 0; padding-left: 18px; font-size: 13px; line-height: 1.5; }
.items li { margin-bottom: 8px; }
.st { font-weight: 600; }
.tx { color: var(--text-2); }
</style>
