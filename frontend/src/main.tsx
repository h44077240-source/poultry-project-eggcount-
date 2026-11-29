import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import './index.css'
import './i18n'
import { registerSW } from 'virtual:pwa-register'

// ─── FORCE-KILL all stale service workers and caches ───────────────────────
// This runs BEFORE mounting React so old SW never serves stale JS again.
if ('serviceWorker' in navigator) {
  // 1. Unregister every registered SW immediately
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((reg) => {
      reg.unregister()
    })
  })

  // 2. Delete every cache bucket (old Workbox precache, runtime-cache, etc.)
  if ('caches' in window) {
    caches.keys().then((cacheNames) => {
      cacheNames.forEach((name) => {
        caches.delete(name)
      })
    })
  }
}

// ─── Re-register fresh SW (gets the NEW bundle, not stale) ─────────────────
if ('serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateSW(true)
    },
    onRegisteredSW(_swScriptUrl, registration) {
      if (registration) {
        // Force the new SW to activate without waiting
        registration.update()
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' })
        }
      }
    }
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#1a2235',
            color: '#f1f5f9',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '10px',
            fontSize: '0.875rem',
          },
          success: { iconTheme: { primary: '#10b981', secondary: '#fff' } },
          error:   { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
)
