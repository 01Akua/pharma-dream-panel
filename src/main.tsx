import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/source-serif-4'
import './styles/base.css'
import './styles/components.css'
import './styles/motion.css'
import './styles/layout.css'
import './styles/phase2.css'
import App from './App'
import { StoreProvider } from './state/store'
import { UiProvider } from './state/ui'

// Vidrio líquido (refracción SVG en backdrop-filter): solo Chromium; el resto usa el desenfoque simple.
if (/Chrome\//.test(navigator.userAgent)) document.documentElement.classList.add('liquid')

createRoot(document.getElementById('root')!).render(
  <StrictMode><StoreProvider><UiProvider><App /></UiProvider></StoreProvider></StrictMode>,
)

// PWA: registra el service worker solo en producción
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined))
