import { appendFileSync } from 'node:fs'
import { generateSW } from 'workbox-build'

const result = await generateSW({
  globDirectory: 'dist',
  globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2,webmanifest,txt,json,wasm}'],
  swDest: 'dist/sw.js',
  navigateFallback: '/index.html',
  // A navigation fallback must never answer the decoder binary with index.html.
  navigateFallbackDenylist: [/\.wasm$/i],
  clientsClaim: true,
  skipWaiting: true,
  cleanupOutdatedCaches: true,
  maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
  // Food lookups stay network-only. Logging is local and does not need a cache.
  runtimeCaching: [],
})

for (const warning of result.warnings) {
  console.warn(warning)
}

if (result.count === 0) {
  throw new Error('Service worker precache is empty.')
}

appendFileSync(
  'dist/sw.js',
  `\nself.addEventListener('message', (event) => {\n  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()\n})\n`,
)

console.log(`Service worker precached ${result.count} files (${result.size} bytes).`)
