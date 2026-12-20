import { execSync } from 'node:child_process'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

function plateCommit(): string {
  const fromEnv = process.env.COMMIT_REF || process.env.VERCEL_GIT_COMMIT_SHA || ''
  if (fromEnv.trim()) return fromEnv.trim()
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

const plateBuildTime = new Date().toISOString()
const plateCommitSha = plateCommit()

export default defineConfig({
  define: {
    'import.meta.env.VITE_PLATE_COMMIT': JSON.stringify(plateCommitSha),
    'import.meta.env.VITE_PLATE_BUILD_TIME': JSON.stringify(plateBuildTime),
  },
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 4731,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4731,
    strictPort: true,
  },
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
