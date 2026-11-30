import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// La nota metodológica de espejos respalda la gráfica del embalse y es opcional. Se revisa al compilar (no con una
// consulta en el navegador, que daría un 404 si no existiera): con el archivo en public/data, la tarjeta la enlaza.
// Cuenta solo si trae texto y no es una página HTML; mismo criterio que esNotaValida en src/lib/embalse.ts.
const rutaNota = fileURLToPath(new URL('./public/data/nota_metodologica_espejos_0.1.md', import.meta.url))
const hayNota = existsSync(rutaNota) && /^(?!<!doctype|<html)\S/i.test(readFileSync(rutaNota, 'utf-8').trimStart())

// base relativa: el sitio funciona igual en la raíz de un dominio o dentro de /nombre-del-repositorio/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  define: { __NOTA_ESPEJOS__: JSON.stringify(hayNota) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icono.svg', 'qr.png'],
      manifest: {
        name: 'Agua y territorio · Laboratorio Valle de Bravo',
        short_name: 'Agua y territorio',
        description: 'Datos públicos y preguntas sobre acceso al agua en Valle de Bravo. Prototipo en validación.',
        lang: 'es-MX',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F2F3F4',
        theme_color: '#1A1A1A',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,json,geojson,pdf,txt,md}'],
        maximumFileSizeToCacheInBytes: 3_000_000,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'mapa-base',
              expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // La lluvia usa su copia validada en localStorage, con fecha original.
          // Un respaldo HTTP opaco haría pasar datos antiguos por una consulta nueva.
        ],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['src/**/*.test.ts'] },
})
