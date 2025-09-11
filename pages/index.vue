<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'

const { data } = await useFetch('/api/guide')

const lenses = computed(() => data.value?.lenses ?? [])
const scenes = computed(() => data.value?.scenes ?? [])
const images = computed(() => data.value?.images ?? {}) as any

const isBaseline = (l: any) =>
  l?.isBaseline === true || /naked\s*eye/i.test(String(l?.name || l?.rawName || ''))

const nakedEyeLensId = computed(() => lenses.value.find((l: any) => isBaseline(l))?.id || '')

// Only non-baseline lenses in the first dropdown
const selectableLenses = computed(() => lenses.value.filter((l: any) => !isBaseline(l)))

// UI state
const selectedLensId  = ref<string>('')
const selectedSceneId = ref<string>('')

// Default selections
watchEffect(() => {
  if (!selectedLensId.value && selectableLenses.value.length) {
    selectedLensId.value = selectableLenses.value[0].id
  }
  if (!selectedSceneId.value && scenes.value.length) {
    selectedSceneId.value = scenes.value[0].id
  }
})

// RIGHT (background) = selected lens
const rightSelectedUrl = computed(() => {
  const l = selectedLensId.value, s = selectedSceneId.value
  return (images.value?.[l]?.[s]) || ''
})

// LEFT (revealed) = Naked Eye preferred; else another lens; else duplicate RIGHT
const leftNakedEyeUrl = computed(() => {
  const s = selectedSceneId.value
  const ne = nakedEyeLensId.value
  if (s && ne && images.value?.[ne]?.[s]) return images.value[ne][s]
  for (const l of lenses.value) {
    if (l.id === selectedLensId.value) continue
    const url = images.value?.[l.id]?.[s]
    if (url) return url
  }
  return rightSelectedUrl.value || ''
})

function deriveSceneNameFromUrls(sceneId: string): string {
  const urls: string[] = []
  const ne = nakedEyeLensId.value
  if (ne && images.value?.[ne]?.[sceneId]) urls.push(images.value[ne][sceneId])
  if (selectedLensId.value && images.value?.[selectedLensId.value]?.[sceneId]) {
    urls.push(images.value[selectedLensId.value][sceneId])
  }
  if (!urls.length) {
    for (const l of lenses.value) {
      const u = images.value?.[l.id]?.[sceneId]
      if (u) { urls.push(u); break }
    }
  }
  const j = urls.join(' ').toLowerCase()
  if (/\broad\b/.test(j)) return 'Road'
  if (/\bmountain\b/.test(j)) return 'Mountain'
  if (/\bbeach\b/.test(j)) return 'Beach'
  // fallback: Scene 1/2/3 based on numeric id
  const n = Number(sceneId)
  if (!Number.isNaN(n)) return `Scene ${n + 1}`
  return 'Scene'
}

// Scenes list with display names
const displayScenes = computed(() => {
  return (scenes.value || []).map((s: any) => {
    const name = String(s?.name ?? '')
    const friendly = /^\d+$/.test(name) ? deriveSceneNameFromUrls(String(s.id)) : name
    return { id: String(s.id), name: friendly }
  })
})
</script>

<template>
  <!-- Background Overlay Frame -->
  <div class="pdp relative bg-white">
    <div class="absolute inset-0 bg-[#1A1A1A] opacity-80"></div>

    <main class="relative mx-auto w-full max-w-[1440px] min-h-[1024px] px-4">
      <div class="absolute left-4 right-4 top-[66px] bottom-[16px] bg-white rounded-[10px] shadow-lg">
        <!-- Close -->
        <button
          class="absolute right-4 top-3 text-white text-[18px] leading-[22px] font-normal opacity-90 hover:opacity-100 underline decoration-white/30 decoration-1"
          @click="$router.back?.()"
          aria-label="Close lens guide"
        >
          Close
        </button>

        <div class="h-full grid grid-cols-[320px_minmax(0,1fr)] gap-6 p-6 md:p-8">
          <!-- LEFT: Controls -->
          <aside class="flex flex-col gap-4">
            <!-- Lens Select -->
            <div class="lens-guide__select relative">
              <label class="sr-only" for="lensSelect">Lens</label>
              <div class="relative h-9 rounded-[5px] border border-[#898989] bg-white px-3">
                <select
                  id="lensSelect"
                  v-model="selectedLensId"
                  class="appearance-none w-full h-full bg-transparent pr-7 text-[14px] leading-[17px] font-extralight outline-none"
                  aria-label="Lens"
                >
                  <option v-for="l in selectableLenses" :key="l.id" :value="l.id">
                    {{ l.name }}
                  </option>
                </select>
                <svg class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M5 7l5 6 5-6" stroke="#999" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                </svg>
              </div>
            </div>

            <!-- Scene Select -->
            <div class="lens-guide__select relative">
              <label class="sr-only" for="sceneSelect">Scene</label>
              <div class="relative h-9 rounded-[5px] border border-[#898989] bg-white px-3">
                <select
                  id="sceneSelect"
                  v-model="selectedSceneId"
                  class="appearance-none w-full h-full bg-transparent pr-7 text-[14px] leading-[17px] font-extralight outline-none"
                  aria-label="Scene"
                >
                  <option v-for="s in displayScenes" :key="s.id" :value="s.id">
                    {{ s.name }}
                  </option>
                </select>
                <!-- single chevron -->
                <svg class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M5 7l5 6 5-6" stroke="#999" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                </svg>
              </div>
            </div>
          </aside>

          <!-- RIGHT: Slider (LEFT = Naked Eye, RIGHT = Selected Lens) -->
          <section class="relative">
            <div class="relative h-full rounded-2xl overflow-hidden">
              <BeforeAfterSlider
                :before-src="rightSelectedUrl"
                :after-src="leftNakedEyeUrl"
                :initialSplit="50"
              />
              <div class="pointer-events-none absolute left-0 right-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-black/30 opacity-80" />
            </div>
          </section>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.pdp {}
/* No extra styles necessary: chevrons are single due to `appearance-none` */
</style>
