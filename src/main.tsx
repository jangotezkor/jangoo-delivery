import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installAuthFetch } from './utils/apiAuth'

const tgApp = window.Telegram?.WebApp;
if (tgApp) {
  try {
    tgApp.ready();
    tgApp.expand();
    if (typeof tgApp.isVersionAtLeast === 'function' && tgApp.isVersionAtLeast('7.7')) tgApp.disableVerticalSwipes?.();
  } catch {
    // not supported in this client
  }
}

installAuthFetch()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
