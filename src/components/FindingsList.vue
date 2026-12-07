<script setup lang="ts">
import { ref } from 'vue'
import type { Finding, Strength } from '../engine/hhReview'

defineProps<{ findings: Finding[]; strengths: Strength[]; emptyText?: string }>()
const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const open = ref<Record<string, boolean>>({})
const SEV: Record<string, string> = { big: 'Big leak', medium: 'Leak', small: 'Small' }
const short = (t: string) => t.replace(/^\d{4}\/\d\d\/\d\d /, '').replace(/ CET$/, '')
</script>

<template>
  <section class="card-panel">
    <h3>What to fix first</h3>
    <p v-if="!findings.length" class="muted">{{ emptyText ?? 'No clear leaks found in these hands. Nice. Play more hands for a better read.' }}</p>
    <ol class="finds">
      <li v-for="f in findings" :key="f.id" :class="f.severity">
        <div class="fh"><span class="sev">{{ SEV[f.severity] }}</span><b>{{ f.title }}</b><span class="muted small">{{ f.count }} {{ f.id === 'away' ? 'hands' : f.count === 1 ? 'time' : 'times' }}</span></div>
        <p><b>Why it costs you:</b> {{ f.why }}</p>
        <p><b>What to do:</b> {{ f.fix }}</p>
        <button class="link" @click="open[f.id] = !open[f.id]">{{ open[f.id] ? 'Hide' : 'Show' }} examples</button>
        <ul v-if="open[f.id]" class="ex"><li v-for="e in f.examples" :key="e.hand + e.note"><span class="cards">{{ e.cards }}</span> {{ e.pos }}, {{ e.stackBB }}bb <span class="muted">{{ e.note }}<template v-if="e.time"> ({{ short(e.time) }})</template></span></li></ul>
        <button class="small-btn" @click="emit('go', f.learn.tab)">{{ f.learn.label }}</button>
      </li>
    </ol>
  </section>

  <section v-if="strengths.length" class="card-panel">
    <h3>What you did well</h3>
    <ul class="good"><li v-for="s in strengths" :key="s.title"><b>{{ s.title }}</b> <span class="muted small">({{ s.count }})</span><br /><span class="muted small">{{ s.examples.map((e) => e.cards + ' ' + e.pos).join(' · ') }}</span></li></ul>
  </section>
</template>

<style scoped>
.finds { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 16px; }
.finds > li { border-left: 4px solid var(--border); padding-left: 12px; display: grid; gap: 4px; justify-items: start; }
.finds > li.big { border-left-color: #ef4444; } .finds > li.medium { border-left-color: #f59e0b; } .finds > li.small { border-left-color: #60a5fa; }
.finds p { margin: 2px 0; line-height: 1.55; max-width: 72ch; }
.fh { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.sev { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; padding: 1px 8px; border-radius: 999px; background: var(--border); }
.link { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font-size: 13px; }
.ex { margin: 4px 0; padding-left: 18px; font-size: 13px; display: grid; gap: 4px; }
.cards { font-weight: 700; font-variant-numeric: tabular-nums; }
.good { margin: 6px 0 0; padding-left: 18px; display: grid; gap: 8px; }
.small-btn { padding: 5px 12px; font-size: 13px; }
</style>
