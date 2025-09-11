import { defineEventHandler, setResponseHeaders, sendError, createError, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'

/* ---------------- utilities ---------------- */

const toSlug = (input: any) =>
  String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const titleCase = (s: string) =>
  String(s || '')
    .split(/[\s-_/]+/)
    .filter(Boolean)
    .map(w => w[0]?.toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')

const isBaselineText = (v: string) =>
  /naked\s*eye|naked|no\s*lens|baseline|clear|none/i.test(String(v || ''))

function getFromPaths(obj: any, paths: string[][]): string {
  for (const p of paths) {
    let cur = obj, ok = true
    for (const k of p) {
      if (!cur || typeof cur !== 'object' || !(k in cur)) { ok = false; break }
      cur = cur[k]
    }
    if (ok && (typeof cur === 'string' || typeof cur === 'number')) {
      const v = String(cur).trim()
      if (v) return v
    }
  }
  return ''
}

/** Build “8KO Polarised Fire” (or fallback) */
function formatLensLabel(typeRaw: string, colourRaw: string, fallback: string) {
  const t = (typeRaw || '').trim()
  const c = titleCase(colourRaw || '')
  if (!t && !c) return fallback || ''
  if (/^8ko$/i.test(t)) return `8KO Polarised${c ? ' ' + c : ''}`.trim()
  return [t.toUpperCase(), c].filter(Boolean).join(' ')
}

/** colour detection – permissive to catch tokens like “8blue”, “nblue”, “rgle_8gold” */
const COLOUR_PATTERNS: Array<{ re: RegExp; name: string }> = [
  { re: /fire|sunset/i,        name: 'Fire' },
  { re: /blue|azure|navy/i,    name: 'Blue' },
  { re: /gold|golden/i,        name: 'Gold' },
  { re: /green|forest|jade/i,  name: 'Green' },
  { re: /pink|rose|magenta/i,  name: 'Rose' },
  { re: /smoke|grey|gray/i,    name: 'Smoke' },
  { re: /silver/i,             name: 'Silver' },
  { re: /purple|violet/i,      name: 'Purple' },
  { re: /amber/i,              name: 'Amber' },
  { re: /brown|bronze|copper/i,name: 'Brown' },
  { re: /ice/i,                name: 'Ice' },
  { re: /red/i,                name: 'Red' },
  { re: /orange/i,             name: 'Orange' },
]

function colourFromText(s: string): string {
  const hay = String(s || '')
  for (const { re, name } of COLOUR_PATTERNS) if (re.test(hay)) return name
  return ''
}
function colourFromUrls(urls: string[]): string {
  const scores: Record<string, number> = {}
  for (const u of urls) for (const { re, name } of COLOUR_PATTERNS) if (re.test(u)) scores[name] = (scores[name] || 0) + 1
  return Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
}

/** Resolve a real image URL */
function resolveImageUrl(anyVal: any): string | null {
  const tryString = (s: string): string | null => {
    const v = (s ?? '').trim()
    if (!v) return null
    if (/^(https?:)?\/\//i.test(v)) return v.startsWith('//') ? `https:${v}` : v
    if (/^(data:|blob:)/i.test(v)) return v
    return null
  }

  if (typeof anyVal === 'string') return tryString(anyVal)

  if (Array.isArray(anyVal)) {
    for (const x of anyVal) { const ok = resolveImageUrl(x); if (ok) return ok }
    return null
  }

  if (anyVal && typeof anyVal === 'object') {
    // common keys first
    const prefs = [
      'imageUrl', 'imageURL', 'url', 'src', 'image',
      'desktop', 'mobile', 'lg', 'md', 'sm',
      'href', 'original', 'path', 'file'
    ]
    for (const k of prefs) {
      if (k in anyVal) {
        const ok = resolveImageUrl((anyVal as any)[k])
        if (ok) return ok
      }
    }
    // any nested value
    for (const v of Object.values(anyVal)) {
      const ok = resolveImageUrl(v)
      if (ok) return ok
    }
    // last resort: scan strings on this object
    for (const v of Object.values(anyVal)) {
      if (typeof v === 'string') {
        const ok = tryString(v)
        if (ok) return ok
      }
    }
  }
  return null
}

function sceneNameFromUrls(urls: string[]): string {
  const j = urls.join(' ').toLowerCase()
  if (/\broad\b/.test(j)) return 'Road'
  if (/\bmountain\b/.test(j)) return 'Mountain'
  if (/\bbeach\b/.test(j)) return 'Beach'
  return 'Scene'
}

/* ---------------- normaliser ---------------- */

function normaliseScenePayload(raw: any, debugMode = false) {
  type Lens = {
    id: string
    name: string
    rawName?: string
    lensType?: string
    lensColour?: string
    isBaseline?: boolean
  }
  type Scene = { id: string; name: string }

  const lensesMap = new Map<string, Lens>()
  const scenesMap = new Map<string, Scene>()
  const images: Record<string, Record<string, string>> = {}
  const debugScenes: Array<any> = []

  const ensureScene = (display: string) => {
    const name = display || 'Scene'
    const id = toSlug(name)
    if (!scenesMap.has(id)) scenesMap.set(id, { id, name })
    return id
  }

  /** Create/return a lens entry (colour-specific ids). */
  const ensureLens = (seed: { name?: string; id?: string; lensType?: string; lensColour?: string; isBaseline?: boolean }) => {
    const rawName = String(seed.name ?? seed.id ?? '').trim()
    const type    = String(seed.lensType ?? '').trim() || '8KO'
    const colour  = String(seed.lensColour ?? '').trim()
    const base    = !!seed.isBaseline || isBaselineText(rawName) || isBaselineText(type)

    const id = base
      ? 'naked-eye'
      : (colour
          ? `8ko-${toSlug(colour)}`
          : (seed.id ? toSlug(seed.id) : toSlug(rawName || '8ko')))

    const name = base ? 'Naked Eye' : formatLensLabel(type, colour, rawName || id)

    if (!lensesMap.has(id)) {
      lensesMap.set(id, {
        id, name, rawName,
        lensType: type,
        lensColour: colour,
        isBaseline: base
      })
    }
    return id
  }

  const setImage = (lensSeed: Parameters<typeof ensureLens>[0], sceneName: string, val: any) => {
    const url = resolveImageUrl(val); if (!url) return
    const lensId  = ensureLens(lensSeed)
    const sceneId = ensureScene(sceneName)
    if (!images[lensId]) images[lensId] = {}
    images[lensId][sceneId] = url
  }

  /* ---- CASE: sample JSON shape (per-scene: nakedEyeImage + sceneImages) ---- */
  if (raw && Array.isArray(raw.scenes)) {
    for (const s of raw.scenes) {
      // support `sceneName` in addition to name/title
      let sceneName = getFromPaths(s, [['name'], ['title'], ['sceneName']]) || ''
      const sceneIdRaw = getFromPaths(s, [['id'], ['slug']]) || ''
      const urlsForNaming: string[] = []
      const dbgItems: Array<{ key: string; foundUrl: boolean; colour?: string; urlSample?: string; metaOnly?: boolean }> = []

      // baseline per scene
      const naked = getFromPaths(s, [['nakedEyeImage'], ['naked_eye'], ['baseline'], ['clearImage']])
      if (naked) {
        setImage({ name: 'Naked Eye', id: 'naked-eye', isBaseline: true, lensType: '8KO' }, sceneName || sceneIdRaw, naked)
        urlsForNaming.push(naked)
        if (debugMode) dbgItems.push({ key: 'nakedEyeImage', foundUrl: true, colour: '', urlSample: naked })
      } else if (debugMode) {
        dbgItems.push({ key: 'nakedEyeImage', foundUrl: false })
      }

      // nested image maps (per-lens images for this scene)
      const nested =
        (s as any).sceneImages ||
        (s as any).lensImages ||
        (s as any).images?.sceneImages

      if (typeof nested === 'string') {
        const url = resolveImageUrl(nested)
        if (url) {
          urlsForNaming.push(url)
          const colour = colourFromUrls([url]) || colourFromText(url)
          setImage({ name: `8KO ${colour || 'Variant'}`, lensType: '8KO', lensColour: colour || '' }, sceneName || sceneIdRaw, url)
          if (debugMode) dbgItems.push({ key: 'sceneImages', foundUrl: true, colour: colour || undefined, urlSample: url })
        } else if (debugMode) {
          dbgItems.push({ key: 'sceneImages', foundUrl: false })
        }
      } else if (Array.isArray(nested)) {
        for (const entry of nested) {
          const url = resolveImageUrl((entry as any)?.url ?? entry)
          const keyish = getFromPaths(entry, [['name'], ['id'], ['slug']]) || 'variant'
          if (url) {
            urlsForNaming.push(url)
            const type   = getFromPaths(entry, [['lensType'], ['type']]) || '8KO'
            let colour   = getFromPaths(entry, [['lensColour'], ['lensColor'], ['colour'], ['color']])
            if (!colour) colour = colourFromText(`${keyish} ${url}`) || colourFromUrls([url])
            setImage({ name: `8KO ${colour || keyish}`, lensType: type, lensColour: colour || '' }, sceneName || sceneIdRaw, url)
            if (debugMode) dbgItems.push({ key: keyish, foundUrl: true, colour: colour || undefined, urlSample: url })
          } else if (debugMode) {
            dbgItems.push({ key: keyish, foundUrl: false })
          }
        }
      } else if (nested && typeof nested === 'object') {
        for (const [k, v] of Object.entries(nested)) {
          const key = String(k)
          const url = resolveImageUrl(v)
          const typeFromVal   = getFromPaths(v, [['lensType'], ['type'], ['lens_type']]) || '8KO'
          const colourFromVal = getFromPaths(v, [['lensColour'], ['lensColor'], ['colour'], ['color']])

          let colour = (colourFromVal || '').trim()
          if (!colour) colour = colourFromText(key)
          if (!colour && url) colour = colourFromUrls([url])
          if (!colour && url) {
            const file = url.split('/').pop() || ''
            colour = colourFromText(file)
          }

          if (url) {
            urlsForNaming.push(url)
            setImage({ name: key, lensType: typeFromVal || '8KO', lensColour: colour || '' }, sceneName || sceneIdRaw, url)
            if (debugMode) dbgItems.push({ key, foundUrl: true, colour: colour || undefined, urlSample: url })
          } else {
            // If metadata exists but no URL in this scene, still register the lens (for dropdown),
            // but mark as meta-only in debug.
            if (typeFromVal || colour) {
              ensureLens({ name: key, lensType: typeFromVal || '8KO', lensColour: colour || '' })
              if (debugMode) dbgItems.push({ key, foundUrl: false, colour: colour || undefined, metaOnly: true })
            } else if (debugMode) {
              dbgItems.push({ key, foundUrl: false })
            }
          }
        }
      } else if (debugMode) {
        dbgItems.push({ key: 'sceneImages', foundUrl: false })
      }

      /* NEW: also scan OTHER KEYS on the scene object (siblings of sceneImages)
         for entries like rgle_8brown/rgle_8gold that include { lensType, lensColour, imageUrl } */
      const known = new Set(['name','title','sceneName','id','slug','nakedEyeImage','naked_eye','baseline','clearImage','sceneImages','lensImages','images'])
      for (const [k, v] of Object.entries(s)) {
        if (known.has(k)) continue

        const key = String(k)
        const url = resolveImageUrl(v)
        const typeFromVal   = getFromPaths(v, [['lensType'], ['type'], ['lens_type']]) || ''
        const colourFromVal = getFromPaths(v, [['lensColour'], ['lensColor'], ['colour'], ['color']]) || ''

        // Only treat as a lens if have some lens metadata or the key looks like a lens key
        const looksLikeLensKey = /8[a-z]+/i.test(key) || /rgl[e]?_/i.test(key)
        const hasLensMeta = !!(typeFromVal || colourFromVal)

        if (!looksLikeLensKey && !hasLensMeta && !url) {
          if (debugMode) dbgItems.push({ key, foundUrl: false })
          continue
        }

        const type = typeFromVal || '8KO'
        let colour = (colourFromVal || '').trim()
        if (!colour) colour = colourFromText(key)
        if (!colour && url) colour = colourFromUrls([url])
        if (!colour && url) {
          const file = url.split('/').pop() || ''
          colour = colourFromText(file)
        }

        if (url) {
          urlsForNaming.push(url)
          setImage({ name: key, lensType: type, lensColour: colour || '' }, sceneName || sceneIdRaw, url)
          if (debugMode) dbgItems.push({ key, foundUrl: true, colour: colour || undefined, urlSample: url })
        } else {
          // register lens so it appears in dropdown
          ensureLens({ name: key, lensType: type, lensColour: colour || '' })
          if (debugMode) dbgItems.push({ key, foundUrl: false, colour: colour || undefined, metaOnly: true })
        }
      }

      // derive scene display name when missing or numeric (“0”, “1” …)
      if (!sceneName || /^\d+$/.test(sceneName)) {
        sceneName = sceneNameFromUrls(urlsForNaming)
      }
      const sceneId = ensureScene(sceneName)
      if (debugMode) debugScenes.push({ sceneId, sceneName, items: dbgItems })
    }
  }
  /* ---- CASE: generic lenses + scenes + images ---- */
  else if (raw && Array.isArray(raw.lenses) && Array.isArray(raw.scenes) && raw.images) {
    const lensKeyToMeta = new Map<string, any>()
    raw.lenses.forEach((l: any) =>
      lensKeyToMeta.set(String(getFromPaths(l, [['id'], ['name'], ['label']]) || ''), l)
    )
    for (const [lensKey, perScene] of Object.entries<Record<string, any>>(raw.images || {})) {
      for (const [sceneKey, val] of Object.entries(perScene || {})) {
        const url = resolveImageUrl(val)
        if (url) {
          const meta  = lensKeyToMeta.get(lensKey) || { name: lensKey }
          const type  = getFromPaths(meta, [['lensType'], ['type']]) || '8KO'
          let colour  = getFromPaths(meta, [['lensColour'], ['lensColor'], ['colour'], ['color']])
          if (!colour) colour = colourFromText(lensKey) || colourFromUrls([url])
          setImage({ name: lensKey, lensType: type, lensColour: colour || '' }, String(sceneKey), url)
          if (debugMode) debugScenes.push({ sceneId: String(sceneKey), sceneName: String(sceneKey), items: [{ key: String(lensKey), foundUrl: true, colour, urlSample: url }] })
        } else if (debugMode) {
          debugScenes.push({ sceneId: String(sceneKey), sceneName: String(sceneKey), items: [{ key: String(lensKey), foundUrl: false } ]})
        }
      }
    }
  }
  /* ---- CASE: plain object map { [scene]: { [lens]: url } } ---- */
  else if (raw && typeof raw === 'object') {
    for (const [sceneKey, perScene] of Object.entries<any>(raw)) {
      const dbgItems: any[] = []
      for (const [lensKey, val] of Object.entries(perScene || {})) {
        const url = resolveImageUrl(val)
        if (url) {
          const colour = colourFromText(lensKey) || colourFromUrls([url])
          setImage({ name: lensKey, lensType: '8KO', lensColour: colour || '' }, String(sceneKey), url)
          dbgItems.push({ key: String(lensKey), foundUrl: true, colour, urlSample: url })
        } else {
          dbgItems.push({ key: String(lensKey), foundUrl: false })
        }
      }
      if (debugMode) debugScenes.push({ sceneId: String(sceneKey), sceneName: String(sceneKey), items: dbgItems })
    }
  }

  /** Enrich lens names/ids so each colour is distinct across scenes */
  for (const [id, lens] of Array.from(lensesMap.entries())) {
    if (lens.isBaseline) { lens.name = 'Naked Eye'; continue }

    let type = (lens.lensType || '').trim() || '8KO'
    let col  = (lens.lensColour || '').trim()
    if (!col) {
      const urls = Object.values(images[id] || {})
      col = colourFromText(`${lens.rawName || ''} ${id}`) || colourFromUrls(urls as string[])
    }
    lens.name = formatLensLabel(type, col, lens.rawName || id)
    lens.lensType = type
    lens.lensColour = col

    const desiredId = `8ko-${toSlug(col || id)}`
    if (desiredId !== id) {
      images[desiredId] = images[desiredId] || {}
      Object.assign(images[desiredId], images[id] || {})
      lensesMap.delete(id)
      lensesMap.set(desiredId, { ...lens, id: desiredId })
      delete images[id]
    } else {
      lensesMap.set(id, lens)
    }
  }

  // extra debug: show raw scene keys & sceneImages keys of first scene
  const rawPreview =
    Array.isArray(raw?.scenes) && raw.scenes.length
      ? {
          firstSceneKeys: Object.keys(raw.scenes[0]),
          sceneImagesType: typeof (raw.scenes[0] as any).sceneImages,
          sceneImagesKeys:
            (typeof (raw.scenes[0] as any).sceneImages === 'object' && (raw.scenes[0] as any).sceneImages)
              ? Object.keys((raw.scenes[0] as any).sceneImages)
              : undefined
        }
      : undefined

  return {
    lenses: Array.from(lensesMap.values()),
    scenes: Array.from(scenesMap.values()),
    images,
    _debug: debugMode ? { scenes: debugScenes, rawPreview } : undefined
  }
}

/* ---------------- handler ---------------- */

export default defineEventHandler(async (event) => {
  const cfg = useRuntimeConfig()
  const PRODUCT_URL = cfg.public?.PRODUCT_URL || 'https://www.sungod.co/products/9150/renegades?pdp=1'
  const SCENE_URL   = cfg.public?.SCENE_URL   || 'https://gist.githubusercontent.com/robwatkiss/09f2461e02d372747dad5fe56ff2251f/raw/b942d9ba21e10889a6cfce639c1a12f6bb2bfa0e/Senior%2520Frontend%2520Developer%2520Task%2520-%2520Sample%2520Lens%2520Guide%2520Data.json'

  // CORS for local dev
  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  })

  try {
    // Scene JSON might be served as text/plain → parse manually
    const sceneText = await $fetch<string>(SCENE_URL, {
      responseType: 'text',
      headers: { accept: 'application/json, text/plain, */*' }
    })
    const sceneRaw = JSON.parse(sceneText)

    const productHtml = await $fetch<string>(PRODUCT_URL, { responseType: 'text' }).catch(() => '')
    const productTitle = productHtml.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() || null
    const productName = (productTitle ? (productTitle.split('|')[0] || '').trim() : 'Renegades') || 'Renegades'

    const q = getQuery(event)
    const debugMode = String(q?.debug ?? '') === '1'

    const { lenses, scenes, images, _debug } = normaliseScenePayload(sceneRaw, debugMode)

    return {
      meta: {
        product: { id: 9150, name: productName, url: PRODUCT_URL },
        sources: { product: PRODUCT_URL, scenes: SCENE_URL },
        generatedAt: new Date().toISOString()
      },
      lenses, scenes, images,
      ...(debugMode ? { debug: _debug } : {})
    }
  } catch (err: any) {
    return sendError(event, createError({
      statusCode: 502,
      statusMessage: 'Upstream fetch failed',
      data: { message: err?.message || 'Unknown error' }
    }))
  }
})
