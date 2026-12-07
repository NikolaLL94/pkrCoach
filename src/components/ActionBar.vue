<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Action, LegalActions } from '../engine/game'

const props = defineProps<{
  legal: LegalActions
  bb: number
  street: string
  currentBet: number
  heroBet: number
  disabled?: boolean
}>()
const emit = defineEmits<{ act: [Action] }>()

const raiseTo = ref(props.legal.minRaiseTo)
watch(
  () => [props.legal.minRaiseTo, props.legal.maxRaiseTo, props.currentBet],
  () => {
    raiseTo.value = props.legal.minRaiseTo
  },
)

const clamp = (v: number) => Math.max(props.legal.minRaiseTo, Math.min(props.legal.maxRaiseTo, Math.round(v / 5) * 5))
const fmt = (chips: number) => {
  const v = chips / props.bb
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}

const raiseBB = computed({
  get: () => Math.round((raiseTo.value / props.bb) * 100) / 100,
  set: (v: number) => {
    raiseTo.value = clamp(Number(v) * props.bb)
  },
})

const isBet = computed(() => props.currentBet === 0)
const presets = computed(() => {
  const la = props.legal
  if (!la.canRaise) return []
  const out: { label: string; to: number }[] = []
  if (isBet.value) {
    for (const f of [0.33, 0.5, 0.75, 1]) out.push({ label: `${Math.round(f * 100)}%`, to: f * la.pot })
  } else if (props.street === 'preflop') {
    const base = props.currentBet
    for (const m of [2.5, 3, 4]) out.push({ label: `${m}x`, to: base * m })
  } else {
    const afterCall = la.pot + la.callAmount
    for (const f of [0.5, 1]) out.push({ label: `${Math.round(f * 100)}% pot`, to: props.heroBet + la.callAmount + f * afterCall })
  }
  return out
    .map((p) => ({ ...p, to: clamp(p.to) }))
    .filter((p, i, arr) => arr.findIndex((x) => x.to === p.to) === i && p.to < la.maxRaiseTo)
})

function raise() {
  emit('act', { type: 'raise', to: raiseTo.value })
}

defineExpose({ raise })
</script>

<template>
  <div class="bar">
    <div class="row main">
      <button v-if="legal.canFold" class="fold" :disabled="disabled" @click="emit('act', { type: 'fold' })">Fold</button>
      <button v-if="legal.canCheck" :disabled="disabled" @click="emit('act', { type: 'check' })">Check</button>
      <button v-if="legal.canCall" :disabled="disabled" @click="emit('act', { type: 'call' })">
        Call {{ fmt(legal.callAmount) }}
      </button>
      <button v-if="legal.canRaise" class="primary" :disabled="disabled" @click="raise">
        {{ raiseTo >= legal.maxRaiseTo ? 'All-in' : isBet ? 'Bet' : 'Raise to' }} {{ fmt(raiseTo) }}
      </button>
    </div>
    <div v-if="legal.canRaise" class="row sizing">
      <input
        class="slider"
        type="range"
        :min="legal.minRaiseTo"
        :max="legal.maxRaiseTo"
        :step="5"
        :value="raiseTo"
        @input="raiseTo = clamp(Number(($event.target as HTMLInputElement).value))"
      />
      <input
        class="num"
        type="number"
        step="0.5"
        :min="legal.minRaiseTo / bb"
        :max="legal.maxRaiseTo / bb"
        v-model.number="raiseBB"
      />
      <span class="muted">bb</span>
    </div>
    <div v-if="legal.canRaise" class="row presets">
      <button v-for="p in presets" :key="p.label" class="small" @click="raiseTo = p.to">{{ p.label }}</button>
      <button class="small" @click="raiseTo = legal.minRaiseTo">Min</button>
      <button class="small" @click="raiseTo = legal.maxRaiseTo">All-in</button>
    </div>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
}
.row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
}
.main button {
  min-width: 108px;
  padding: 11px 18px;
  font-size: 16px;
}
.fold {
  background: rgba(220, 70, 60, 0.14);
  border-color: rgba(220, 70, 60, 0.6);
  color: var(--blunder);
}
.slider {
  width: 240px;
  padding: 0;
}
.num {
  width: 82px;
}
.small {
  padding: 4px 10px;
  font-size: 13px;
}
</style>
