import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const SW_RELOAD_KEY = 'mishkah_sw_reloaded_at'
  const RELOAD_COOLDOWN_MS = 30_000
  const hadController = Boolean(navigator.serviceWorker.controller)
  let reloading = false

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only reload when replacing an existing SW controller, and at most once per cooldown window
    if (!hadController || reloading) return
    try {
      const lastReload = Number(sessionStorage.getItem(SW_RELOAD_KEY) || 0)
      if (lastReload && Date.now() - lastReload < RELOAD_COOLDOWN_MS) return
      sessionStorage.setItem(SW_RELOAD_KEY, String(Date.now()))
    } catch {
      // sessionStorage may be unavailable in restricted contexts; in-memory guard still protects
    }
    reloading = true
    window.location.reload()
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
