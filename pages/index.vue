<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'


const { data, pending, error } = await useFetch('/api/guide')


const lenses = computed(() => data.value?.lenses ?? [])
const scenes = computed(() => data.value?.scenes ?? [])
const images = computed(() => data.value?.images ?? {})
const productName = computed(() => data.value?.meta?.product?.name ?? 'SunGod')


const selectedLensId = ref<string>('')
const selectedSceneId = ref<string>('')


watchEffect(() => {
if (!selectedLensId.value && lenses.value[0]) selectedLensId.value = lenses.value[0].id
if (!selectedSceneId.value && scenes.value[0]) selectedSceneId.value = scenes.value[0].id
})


const currentImage = computed(() => {
if (!selectedLensId.value || !selectedSceneId.value) return ''
return images.value?.[selectedLensId.value]?.[selectedSceneId.value] || ''
})
</script>


<template>
<main class="lens-guide container mx-auto max-w-6xl p-4 md:p-8">
<header class="lens-guide__header mb-6 md:mb-8">
<h1 class="lens-guide__title text-2xl md:text-3xl font-semibold tracking-tight">
{{ productName }} — Lens Guide (MVP)
</h1>
</header>


<section class="lens-guide__controls grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 mb-6">
<div class="lens-guide__control lens-guide__control--lens">
<label for="lens" class="block text-sm font-medium mb-1">Lens</label>
<select
id="lens"
v-model="selectedLensId"
class="lens-guide__select block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black"
>
<option v-for="lens in lenses" :key="lens.id" :value="lens.id">{{ lens.name }}</option>
</select>
</div>


<div class="lens-guide__control lens-guide__control--scene">
<label for="scene" class="block text-sm font-medium mb-1">Scene</label>
<select
id="scene"
v-model="selectedSceneId"
class="lens-guide__select block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black"
>
<option v-for="scene in scenes" :key="scene.id" :value="scene.id">{{ scene.name }}</option>
</select>
</div>
</section>


<section aria-busy="true" v-if="pending" class="mb-8">
<div class="animate-pulse h-64 md:h-96 w-full rounded-2xl bg-neutral-200" />
</section>


<section v-else-if="error">
<p class="text-sm text-red-600">Failed to load data. Please try again.</p>
</section>


<section v-else class="lens-guide__viewer mb-8">
<LensImagePanner :src="currentImage" :alt="`${productName} — ${selectedLensId} — ${selectedSceneId}`" />
</section>


<footer class="lens-guide__footer text-xs text-neutral-500">
<p>
Data sources merged on the server. Product: <a class="underline" :href="data?.meta?.sources?.product" target="_blank">PDP</a> • Scenes: <a class="underline" :href="data?.meta?.sources?.scenes" target="_blank">Sample JSON</a>
</p>
</footer>
</main>
</template>
</style>