<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ src: string; alt?: string }>()

const container = ref<HTMLElement | null>(null)
const imgRef = ref<HTMLImageElement | null>(null)
const isDragging = ref(false)
const startX = ref(0)
const startPercent = ref(50) // object-position X in percent (0–100)
const percentX = ref(50)

function clamp(n: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, n))
}

function onPointerDown(e: PointerEvent) {
  isDragging.value = true
  startX.value = e.clientX
  startPercent.value = percentX.value
  (e.target as Element)?.setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging.value || !container.value) return
  const rect = container.value.getBoundingClientRect()
  const deltaPx = e.clientX - startX.value
  const deltaPct = (deltaPx / rect.width) * 100
  percentX.value = clamp(startPercent.value + deltaPct)
}

function onPointerUp(e: PointerEvent) {
  isDragging.value = false
  (e.target as Element)?.releasePointerCapture?.(e.pointerId)
}

watch(() => props.src, () => {
  // Reset to center when the user changes lens/scene
  percentX.value = 50
})

onMounted(() => {
  window.addEventListener('pointerup', onPointerUp)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerup', onPointerUp)
})
</script>

<template>
  <div
    ref="container"
    class="lens-guide__viewer relative w-full overflow-hidden rounded-2xl shadow-lg aspect-[16/9] bg-neutral-200"
  >
    <img
      ref="imgRef"
      :src="src"
      :alt="alt || ''"
      class="lens-guide__image block h-full w-full object-cover select-none"
      :style="{ objectPosition: `${percentX}% center` }"
      draggable="false"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
    />

    <div class="lens-guide__hint pointer-events-none absolute inset-x-0 bottom-0 p-3">
      <div class="mx-auto w-max rounded-full bg-black/50 px-3 py-1 text-xs text-white">
        Drag left ↔ right to pan
      </div>
    </div>
  </div>
</template>

<style scoped>
/***** BEM skeleton (paired with Tailwind utility classes) *****/
.lens-guide__viewer {}
.lens-guide__image {}
</style>
