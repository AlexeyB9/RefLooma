import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/golos-text/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import { api } from './api.js'
import App from './App.jsx'
import './styles.css'

const root = createRoot(document.getElementById('root'))
root.render(<main className="boot" role="status">Открываем «Свод»…</main>)

async function connectCloud() {
  const { cloud } = await api('/config', { signal: AbortSignal.timeout(4000) })
  if (!cloud) return null
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(cloud.url, cloud.publishableKey, { auth: { storageKey: 'svod-auth-v1' } })
}

connectCloud().catch(() => null).then(cloud => {
  root.render(<BrowserRouter><App cloud={cloud} /></BrowserRouter>)
})
