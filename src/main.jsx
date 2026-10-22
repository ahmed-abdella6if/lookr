import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { StoreProvider } from './store/StoreContext.jsx'
import { AuthProvider } from './store/AuthContext.jsx'
import { I18nProvider, LanguageBoundary } from './i18n/index.jsx'
import App from './App.jsx'
import { isSupabase } from './lib/supabase.js'
import './index.css'

// A production build without Supabase settings would silently fall back to the demo data
// (fake brands, local-only bag). Refuse to start instead, unless the demo is wanted.
if (import.meta.env.PROD && !isSupabase && import.meta.env.VITE_ALLOW_DEMO !== 'true') {
  document.getElementById('root').innerHTML =
    '<main style="font-family:system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 1.25rem;text-align:center">' +
    '<h1 style="font-size:1.5rem">LOOKR is temporarily unavailable</h1>' +
    '<p style="color:#666">The store is being configured. Please try again shortly. · المتجر قيد الإعداد، حاول مرة أخرى بعد قليل.</p></main>'
  throw new Error('LOOKR: VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are missing in this production build.')
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <AuthProvider>
          <StoreProvider>
            <LanguageBoundary>
              <App />
            </LanguageBoundary>
          </StoreProvider>
        </AuthProvider>
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
)
