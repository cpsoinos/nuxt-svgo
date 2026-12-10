export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  app: {
    baseURL: '/__nuxt-svgo-devtools',
  },
  nitro: {
    output: {
      publicDir: '../dist/client',
    },
  },
  modules: ['@nuxt/devtools-ui-kit'],
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2025-01-01',
})
