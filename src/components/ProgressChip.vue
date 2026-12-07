<script setup lang="ts">
import { computed } from 'vue'
import { useProgress } from '../composables/useProgress'
import { secondsOn, titleOf } from '../engine/progress'

const emit = defineEmits<{ (e: 'go', tab: string): void }>()
const p = useProgress()
const mins = computed(() => Math.floor(secondsOn(p.progress, p.today.value) / 60))
</script>

<template>
  <button class="chip-btn" :title="`${titleOf(p.level.value.level)} · ${p.xp.value} XP · open Daily 30`" @click="emit('go', 'daily')">
    <span class="fl" aria-hidden="true">🔥</span><b>{{ p.streak.value.current }}</b>
    <span class="sep" />Lv <b>{{ p.level.value.level }}</b>
    <span class="sep" /><b>{{ mins }}</b>/{{ p.progress.goalMin }} min
  </button>
  <div class="toasts" aria-live="polite">
    <div v-for="t in p.toasts.value" :key="t.id" class="toast" :class="t.kind">{{ t.text }}</div>
  </div>
</template>

<style scoped>
.chip-btn { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px; font-size: 13px; background: var(--panel-2); border: 1px solid var(--border); color: var(--text); cursor: pointer; }
.sep { width: 1px; height: 14px; background: var(--border); }
.toasts { position: fixed; right: 16px; bottom: 76px; display: grid; gap: 8px; z-index: 50; }
.toast { padding: 10px 16px; border-radius: 10px; background: var(--accent); color: var(--accent-ink); font-weight: 600; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25); animation: pop 0.25s ease-out; }
@keyframes pop { from { transform: translateY(8px); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
</style>
