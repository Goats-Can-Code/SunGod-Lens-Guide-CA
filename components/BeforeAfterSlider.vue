<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed } from 'vue'

const props = defineProps<{
  beforeSrc: string
  afterSrc: string
  initialSplit?: number // 0–100
}>()

const container = ref<HTMLElement | null>(null)
const isDragging = ref(false)
const splitPct = ref(
  typeof props.initialSplit === 'number'
    ? Math.max(0, Math.min(100, props.initialSplit))
    : 50
)

function clamp(n: number, min = 0, max = 100) { return Math.max(min, Math.min(max, n)) }
function setFromClientX(x: number) {
  if (!container.value) return
  const r = container.value.getBoundingClientRect()
  splitPct.value = clamp(((x - r.left) / r.width) * 100)
}
function onPointerDown(e: PointerEvent) {
  isDragging.value = true
  ;(e.target as Element)?.setPointerCapture?.(e.pointerId)
  setFromClientX(e.clientX)
}
function onPointerMove(e: PointerEvent) { if (isDragging.value) setFromClientX(e.clientX) }
function onPointerUp(e: PointerEvent) {
  isDragging.value = false
  ;(e.target as Element)?.releasePointerCapture?.(e.pointerId)
}
function onKeydown(e: KeyboardEvent) {
  const step = e.shiftKey ? 10 : 2
  if (e.key === 'ArrowLeft') { splitPct.value = clamp(splitPct.value - step); e.preventDefault() }
  else if (e.key === 'ArrowRight') { splitPct.value = clamp(splitPct.value + step); e.preventDefault() }
  else if (e.key === 'Home') { splitPct.value = 0; e.preventDefault() }
  else if (e.key === 'End') { splitPct.value = 100; e.preventDefault() }
}
watch(() => [props.beforeSrc, props.afterSrc], () => {
  splitPct.value = typeof props.initialSplit === 'number' ? clamp(props.initialSplit) : 50
})
onMounted(() => window.addEventListener('pointerup', onPointerUp))
onBeforeUnmount(() => window.removeEventListener('pointerup', onPointerUp))

/** Keep both images static, reveal AFTER by clipping (no scaling) */
const afterClipStyle = computed(() => {
  const right = 100 - splitPct.value
  const inset = `inset(0 ${right}% 0 0)`
  return { clipPath: inset, WebkitClipPath: inset, willChange: 'clip-path' } as Record<string, string>
})
const handleLeftStyle = computed(() => ({ left: `calc(${splitPct.value}% - 1px)` }))
</script>

<template>
  <div
    ref="container"
    class="reveal-slider relative w-full h-full overflow-hidden rounded-2xl bg-neutral-200"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
  >
    <!-- BEFORE image -->
    <img
      :src="beforeSrc"
      alt=""
      class="absolute inset-0 h-full w-full object-cover select-none"
      draggable="false"
    />

    <!-- AFTER image -->
    <img
      :src="afterSrc"
      alt=""
      class="absolute inset-0 h-full w-full object-cover select-none"
      :style="afterClipStyle"
      draggable="false"
    />

    <!-- Handle + divider (no labels) -->
    <div
      class="group absolute inset-y-0"
      :style="handleLeftStyle"
      role="slider"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="Math.round(splitPct)"
      aria-label="Before/After reveal control"
      tabindex="0"
      @keydown="onKeydown"
    >
      <div class="absolute inset-y-0 w-[2px] bg-white/80 mix-blend-difference pointer-events-none"></div>
      <div class="absolute top-1/2 -translate-y-1/2 -left-3.5 pointer-events-none">
        <div
          class="h-8 w-8 rounded-full border border-white/80 bg-black/70 backdrop-blur
                 grid place-items-center text-[11px] text-white font-semibold shadow
                 group-hover:scale-105 transition"
        >
          ⇆
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* BEM hooks (visuals via Tailwind utilities) */
.reveal-slider {}
</style>
