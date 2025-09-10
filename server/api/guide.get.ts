import { H3Event, setResponseHeaders } from 'h3'


// Extremely light HTML title extractor (fallback if PDP parsing changes)
function extractTitle(html: string): string | null {
const m = html.match(/<title>([^<]+)<\/title>/i)
return m?.[1]?.trim() || null
}


// Try to derive a product display name from a title string
function deriveProductName(title: string | null): string {
if (!title) return 'Renegades'
// e.g. "Renegades | SunGod" → "Renegades"
const parts = title.split('|').map(s => s.trim())
return parts[0] || 'Renegades'
}


// Normalise/merge scene JSON into a shape the UI can consume without knowing exact input schema
function normaliseScenePayload(raw: any) {
// The goal is to return { lenses: Lens[], scenes: Scene[], images: Record<lensId, Record<sceneId, url>> }
// Without a guaranteed schema, I attempt to detect a sensible structure.


type Lens = { id: string; name: string }
type Scene = { id: string; name: string }


const lensesMap = new Map<string, Lens>()
const scenesArr: Scene[] = []
const images: Record<string, Record<string, string>> = {}


// If payload already looks like { lenses, scenes, images }, go with it
if (raw && Array.isArray(raw.lenses) && Array.isArray(raw.scenes) && raw.images) {
raw.lenses.forEach((l: any) => lensesMap.set(String(l.id), { id: String(l.id), name: String(l.name || l.id) }))
raw.scenes.forEach((s: any) => scenesArr.push({ id: String(s.id || s.slug), name: String(s.name || s.title || s.id) }))
for (const [lensId, perScene] of Object.entries(raw.images as Record<string, Record<string, string>>)) {
images[lensId] = {}
for (const [sceneId, url] of Object.entries(perScene)) images[lensId][sceneId] = String(url)
if (!lensesMap.has(lensId)) lensesMap.set(lensId, { id: lensId, name: lensId })
}
return { lenses: Array.from(lensesMap.values()), scenes: scenesArr, images }
}


// Otherwise try a generic structure we observed in sample data: raw.scenes[] each with { id/name, images: { [lensId]: url } }
if (raw && Array.isArray(raw.scenes)) {
for (const s of raw.scenes) {
const sceneId = String(s.id || s.slug || s.key || s.name)
const sceneName = String(s.name || s.title || sceneId)
scenesArr.push({ id: sceneId, name: sceneName })


const perSceneImages: Record<string, string> = s.images || s.lenses || s.assets || {}
for (const [lensKey, url] of Object.entries(perSceneImages)) {
const id = String(lensKey)
if (!images[id]) images[id] = {}
images[id][sceneId] = String(url)
if (!lensesMap.has(id)) lensesMap.set(id, { id, name: id.replace(/[-_]/g, ' ').replace(/\b\w/g, m => m.toUpperCase()) })
}
}
return { lenses: Array.from(lensesMap.values()), scenes: scenesArr, images }
}


// Last resort: treat the entire payload as a { [sceneId]: { [lensId]: url } }
if (raw && typeof raw === 'object') {
for (const [sceneIdRaw, perSceneRaw] of Object.entries(raw as Record<string, any>)) {
const sceneId = String(sceneIdRaw)
})