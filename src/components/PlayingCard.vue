<script setup lang="ts">
import { computed } from 'vue'
import { RANK_CHARS, SUIT_SYMBOLS, rankOf, suitOf } from '../engine/cards'

const props = defineProps<{ card?: number | null; faceDown?: boolean; small?: boolean }>()

const rank = computed(() => (props.card == null ? '' : RANK_CHARS[rankOf(props.card)]!.replace('T', '10')))
const suit = computed(() => (props.card == null ? '' : SUIT_SYMBOLS[suitOf(props.card)]!))
// four-color deck: clubs green, diamonds blue, hearts red, spades black
const suitClass = computed(() => (props.card == null ? '' : ['club', 'diamond', 'heart', 'spade'][suitOf(props.card)]!))
</script>

<template>
  <div
    class="pc"
    :class="[small && 'small', faceDown ? 'down' : card == null ? 'empty' : suitClass]"
    :aria-label="faceDown ? 'hidden card' : card == null ? 'empty slot' : rank + suit"
  >
    <template v-if="!faceDown && card != null">
      <span class="r">{{ rank }}</span>
      <span class="s">{{ suit }}</span>
    </template>
  </div>
</template>

<style scoped>
.pc {
  width: var(--card-w, 58px);
  height: var(--card-h, 82px);
  border-radius: 8px;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0;
  font-weight: 700;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.45);
  user-select: none;
  line-height: 1;
}
.pc .r {
  font-size: calc(var(--card-w, 58px) * 0.45);
}
.pc .s {
  font-size: calc(var(--card-w, 58px) * 0.48);
  margin-top: -2px;
}
.pc.small {
  width: 44px;
  height: 62px;
}
.pc.small .r {
  font-size: 19px;
}
.pc.small .s {
  font-size: 21px;
}
.pc.spade {
  color: #111827;
}
.pc.heart {
  color: #dc2626;
}
.pc.diamond {
  color: #2563eb;
}
.pc.club {
  color: #15803d;
}
.pc.down {
  background: repeating-linear-gradient(45deg, #1d4ed8, #1d4ed8 6px, #1e40af 6px, #1e40af 12px);
  border: 3px solid #e2e8f0;
}
.pc.empty {
  background: rgba(255, 255, 255, 0.06);
  border: 1px dashed rgba(255, 255, 255, 0.2);
  box-shadow: none;
}
</style>
