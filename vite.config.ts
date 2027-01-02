import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // Keep the existing rich Arabic manifest.webmanifest in /public
      manifest: false,
      workbox: {
        importScripts: ['/sw-notifications.js'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/hadith-data\//],
        // Only precache lean App Shell assets (HTML, CSS, core JS, Adhkar, icons)
        // Heavy lazy data (Constellation, Hadith books, 3D Observatory, Quote Studio)
        // are NEVER precached — they cache lazily on demand when the user opens them.
        maximumFileSizeToCacheInBytes: 1.5 * 1024 * 1024,
        globPatterns: ['**/*.{html,css,js,svg,png,ico,webmanifest}'],
        globIgnores: [
          '**/hadith-data/**',
          '**/ReportErrorModal-*.js',
          '**/IsnadTreeView-*.js',
          '**/EarthMoonObservatory-*.js',
          '**/QuoteStudio-*.js',
          '**/sw.js',
          '**/sw-notifications.js',
          '**/workbox-*.js',
        ],
        runtimeCaching: [
          // 1. Google Fonts CSS stylesheets
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'mishkah-fonts-v1',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          // 2. Google Fonts Webfonts (Amiri Quran, IBM Plex Sans Arabic, etc.)
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mishkah-fonts-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          // 3. Lazy-cached Constellation («الكوكبة»), Hadith Network, Observatory & Studio JS chunks
          {
            urlPattern: /\/assets\/(?:IsnadTreeView|ReportErrorModal|EarthMoonObservatory|QuoteStudio)-.*\.js$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mishkah-constellation-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          // 4. Local Hadith books JSON (lazy cached ONLY when user opens/searches them)
          {
            urlPattern: /\/hadith-data\/.*\.json$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mishkah-hadith-data-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          // 5. External CDN Hadith editions (lazy cached ONLY when user requests a book)
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/gh\/fawazahmed0\/hadith-api.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mishkah-hadith-data-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
          // 6. Quran API responses (surahs & tafsir — backed by IndexedDB + Cache Storage fallback)
          {
            urlPattern: /^https:\/\/api\.alquran\.cloud\/v1\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'mishkah-quran-api-v1',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
          // Note: Audio CDN URLs (everyayah.com, cdn.islamic.network) are intentionally NOT
          // intercepted with runtime caching so streaming never silently drains storage/data.
          // Explicit per-surah offline downloads go into 'mishkah-audio-v1' via offlineCache.ts.
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
})
