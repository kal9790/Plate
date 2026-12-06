import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const mark = (size, radius, dot) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="#16352f"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="#24584f" stroke-width="${Math.round(size * 0.05)}"/>
  <path d="M${size / 2} ${size / 2 - radius} A${radius} ${radius} 0 1 1 ${size / 2 - radius * 0.78} ${size / 2 + radius * 0.62}" fill="none" stroke="#b7f3e4" stroke-width="${Math.round(size * 0.05)}" stroke-linecap="round"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${dot}" fill="#f0c48a"/>
</svg>`

await mkdir('public/icons', { recursive: true })

const favicon = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="8" fill="#16352f"/>
  <circle cx="16" cy="16" r="9" fill="none" stroke="#24584f" stroke-width="2"/>
  <path d="M16 7 A9 9 0 1 1 9 21.5" fill="none" stroke="#b7f3e4" stroke-width="2" stroke-linecap="round"/>
  <circle cx="16" cy="16" r="1.7" fill="#f0c48a"/>
</svg>`

await writeFile('public/favicon.svg', favicon)

async function png(filename, size, radius, dot) {
  const svg = Buffer.from(mark(size, radius, dot))
  await sharp(svg).png().toFile(filename)
}

await png('public/icons/icon-192.png', 192, 56, 7)
await png('public/icons/icon-512.png', 512, 148, 18)
await png('public/icons/icon-maskable-512.png', 512, 118, 16)
await png('public/apple-touch-icon.png', 180, 52, 7)
console.log('Icons written.')
