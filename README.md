**SunGod Lens Guide — MVP**

A small full-stack Nuxt 3 app that demonstrates a Lens Guide MVP for SunGod products.
It fetches scene + product data, normalises it into a stable API contract, and renders a before/after slider:

LEFT (revealed) = Naked Eye

RIGHT (background) = Selected Lens (e.g., 8KO Polarised Blue)



**Tech Stack**

Frontend: Nuxt 3 (Vue 3, Composition API) + TailwindCSS

Backend: Nuxt Nitro (H3) server route (server/api/guide.get.ts)

Styling: Tailwind utilities with light BEM hooks (e.g. lens-guide__select)

Lang: TypeScript end-to-end


**Features**

Robust backend normaliser that accepts multiple data shapes:

sceneImages as string, array, or object

Sibling keys like rgle_8gold with { lensType, lensColour, imageUrl }

Generates a clean contract:

{ 
  lenses: Array<{ id, name, lensType, lensColour, isBaseline }>,
  scenes: Array<{ id, name }>,
  images: Record<lensId, Record<sceneId, url>>
}


Derives friendly scene names (Road / Mountain / Beach) when upstream names are numeric.

Pure CSS/JS before/after slider (no image scaling on drag).

Accessible: visual labels hidden (Figma) but still available via sr-only.

**Getting Started**
# 1) Install
npm i

# 2) Configure (optional)
# Create .env with overrides (see below)

# 3) Run dev
npm run dev

**Environment variables**

These can go in .env:

# Source product page (only used for meta)
NUXT_PUBLIC_PRODUCT_URL=https://www.sungod.co/products/9150/renegades?pdp=1

# Scene data source:
# - Gist root (latest): 
NUXT_PUBLIC_SCENE_URL=https://gist.githubusercontent.com/robwatkiss/09f2461e02d372747dad5fe56ff2251f/raw/
# - OR local demo file (put in /public): 
# NUXT_PUBLIC_SCENE_URL=/lens-scenes.json



**API**
GET /api/guide

Returns the normalised contract:

{
  "meta": { "product": { "id": 9150, "name": "Renegades" }, "generatedAt": "..." },
  "lenses": [ { "id": "naked-eye", "name": "Naked Eye" }, { "id": "8ko-blue", "name": "8KO Polarised Blue" } ],
  "scenes":  [ { "id": "road", "name": "Road" }, { "id": "mountain", "name": "Mountain" } ],
  "images":  { "8ko-blue": { "road": "https://...", "mountain": "https://..." }, "naked-eye": { ... } }
}

GET /api/guide?debug=1

Adds a debug object showing what keys/URLs were discovered per scene.



**Frontend usage**

The page (pages/index.vue) uses:

useFetch('/api/guide') to load data

Two dropdowns:

Lens (non-baseline lenses only; accessible labels are hidden visually)

Scene (friendly names; numeric names are derived from URLs)

<BeforeAfterSlider :before-src="RIGHT" :after-src="LEFT" />


**Sample local JSON (drop in /public/lens-scenes.json)**
{
  "scenes": [
    {
      "name": "Road",
      "nakedEyeImage": "https://www.datocms-assets.com/45158/1655827671-road-naked.jpg?auto=format&h=1400&w=1400",
      "sceneImages": {
        "rgle_8blue":  { "lensType": "8ko", "lensColour": "blue",  "imageUrl": "https://www.datocms-assets.com/45158/1655827698-road-8blue.jpg?auto=format&h=1400&w=1400" },
        "rgle_8gold":  { "lensType": "8ko", "lensColour": "gold",  "imageUrl": "https://example.com/road-8gold.jpg" },
        "rgle_8fire":  { "lensType": "8ko", "lensColour": "fire",  "imageUrl": "https://example.com/road-8fire.jpg" }
      }
    },
    {
      "name": "Mountain",
      "nakedEyeImage": "https://www.datocms-assets.com/45158/1655815211-mountain-naked.jpg?auto=format&h=1400&w=1400",
      "rgle_8blue": { "lensType": "8ko", "lensColour": "blue", "imageUrl": "https://www.datocms-assets.com/45158/1655815355-mountain-nblue.jpg?auto=format&h=1400&w=1400" }
    }
  ]
}


Then set:

NUXT_PUBLIC_SCENE_URL=/lens-scenes.json

**Folder structure (high level)**
.
├── components/
│   └── BeforeAfterSlider.vue     # pure CSS/JS reveal slider
├── pages/
│   └── index.vue                 # main UI; dropdowns + slider
├── server/
│   └── api/
│       └── guide.get.ts          # normalising API (H3/Nitro)
├── public/
│   └── lens-scenes.json          # optional local data for demo
├── nuxt.config.ts                # runtime config, Tailwind, etc.
├── package.json
└── README.md


**Design & Implementation Principles**

Backend as single source of truth: normalises messy inputs to a simple, typed contract.

Defensive parsing: supports different JSON shapes and field names.

Figma fidelity: visual labels hidden; single chevrons; overlay and card layout.

Performance: small bundle; no heavy slider library; two images rendered.

Accessibility: sr-only labels, large hit targets, semantic controls.

Styling: Tailwind utilities + BEM hooks for future theming/tests.



© SunGod assets & brand. Scene images are served from DatoCMS as provided in the task brief.
This repo is for assessment/demo purposes only.
