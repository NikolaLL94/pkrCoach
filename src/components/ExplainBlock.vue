<script setup lang="ts">
import type { HowToStep } from '../engine/howto'

// Hands saved before these fields existed won't have them, so both are optional.
defineProps<{ why?: string[]; howTo?: HowToStep[]; pro?: HowToStep[]; open?: boolean }>()
</script>

<template>
  <div v-if="(why && why.length) || (howTo && howTo.length) || (pro && pro.length)" class="explain">
    <details v-if="howTo && howTo.length" :open="open">
      <summary>How to work it out yourself</summary>
      <ol class="steps">
        <li v-for="(s, i) in howTo" :key="i">
          <div class="st">{{ s.title }}</div>
          <div class="tx">{{ s.text }}</div>
        </li>
      </ol>
    </details>
    <details v-if="pro && pro.length" class="pro">
      <summary>Pro-level view ({{ pro.length }})</summary>
      <ol class="steps">
        <li v-for="(s, i) in pro" :key="i">
          <div class="st">{{ s.title }}</div>
          <div class="tx">{{ s.text }}</div>
        </li>
      </ol>
    </details>
    <details v-if="why && why.length">
      <summary>Why this is the recommendation</summary>
      <p v-for="(w, i) in why" :key="i" class="para">{{ w }}</p>
    </details>
  </div>
</template>

<style scoped>
.explain {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
details {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 10px;
}
details.pro {
  border-color: var(--accent);
}
summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
}
.steps {
  list-style: none;
  margin: 8px 0 2px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.st {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-2);
  margin-bottom: 2px;
}
.tx,
.para {
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-2);
  margin: 0;
}
.para {
  margin: 8px 0 0;
}
</style>
