import { defineNuxtConfig } from 'nuxt/config'

export default defineNuxtConfig({
  modules: ['@nuxtjs/tailwindcss'],

  devtools: { enabled: true },

  runtimeConfig: {
    public: {
      PRODUCT_URL:
        process.env.PRODUCT_URL ??
        'https://www.sungod.co/products/9150/renegades?pdp=1',
      SCENE_URL:
        process.env.SCENE_URL ??
        'https://gist.githubusercontent.com/robwatkiss/09f2461e02d372747dad5fe56ff2251f/raw/'
    }
  },

  app: {
    head: {
      title: 'SunGod Lens Guide — MVP'
    }
  }
})