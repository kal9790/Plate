import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { watchForAppUpdates } from './lib/pwaUpdate.ts'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Plate could not find its root element.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD) watchForAppUpdates()
