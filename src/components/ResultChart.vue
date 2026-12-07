<script setup lang="ts">
import { computed } from 'vue'
import type { HandRecord } from '../engine/record'

const props = defineProps<{ records: HandRecord[] }>()

const W = 640
const H = 220
const PAD = { l: 44, r: 12, t: 12, b: 24 }

const series = computed(() => {
  let a = 0
  let e = 0
  const actual = [0]
  const ev = [0]
  for (const r of props.records) {
    a += r.heroNetBB
    e += r.heroAllInEVBB ?? r.heroNetBB
    actual.push(a)
    ev.push(e)
  }
  return { actual, ev }
})

const bounds = computed(() => {
  const all = [...series.value.actual, ...series.value.ev]
  let min = Math.min(...all)
  let max = Math.max(...all)
  if (max - min < 10) {
    max += 5
    min -= 5
  }
  return { min, max }
})

const x = (i: number, n: number) => PAD.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - PAD.l - PAD.r))
const y = (v: number) => PAD.t + (1 - (v - bounds.value.min) / (bounds.value.max - bounds.value.min)) * (H - PAD.t - PAD.b)

const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i, vals.length).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
const ticks = computed(() => {
  const { min, max } = bounds.value
  return [0, 1, 2, 3, 4].map((i) => min + ((max - min) * i) / 4)
})
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="chart" role="img" aria-label="Cumulative result in big blinds">
    <g v-for="t in ticks" :key="t">
      <line :x1="PAD.l" :x2="W - PAD.r" :y1="y(t)" :y2="y(t)" class="grid" />
      <text :x="PAD.l - 6" :y="y(t) + 4" text-anchor="end" class="axis">{{ t.toFixed(0) }}</text>
    </g>
    <line v-if="bounds.min < 0 && bounds.max > 0" :x1="PAD.l" :x2="W - PAD.r" :y1="y(0)" :y2="y(0)" class="zero" />
    <path :d="path(series.ev)" class="ev" fill="none" />
    <path :d="path(series.actual)" class="actual" fill="none" />
    <text :x="PAD.l" :y="H - 6" class="axis">0</text>
    <text :x="W - PAD.r" :y="H - 6" text-anchor="end" class="axis">{{ records.length }} hands</text>
  </svg>
  <div class="legend">
    <span><i class="sw actual"></i> Actual (bb)</span>
    <span><i class="sw ev"></i> All-in EV adjusted</span>
  </div>
</template>

<style scoped>
.chart {
  width: 100%;
  height: auto;
  display: block;
}
.grid {
  stroke: #263241;
  stroke-width: 1;
}
.zero {
  stroke: #475569;
  stroke-dasharray: 4 4;
}
.axis {
  fill: var(--muted);
  font-size: 11px;
}
.actual {
  stroke: #60a5fa;
  stroke-width: 2.2;
}
.ev {
  stroke: #fbbf24;
  stroke-width: 1.8;
  stroke-dasharray: 5 3;
}
.legend {
  display: flex;
  gap: 18px;
  font-size: 12px;
  color: var(--muted);
  margin-top: 4px;
}
.sw {
  display: inline-block;
  width: 18px;
  height: 3px;
  vertical-align: middle;
  margin-right: 6px;
}
.sw.actual {
  background: #60a5fa;
}
.sw.ev {
  background: #fbbf24;
}
</style>
