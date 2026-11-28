import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './assets/schrift/outfit.css'
import App from './App.jsx'
import { isNative } from './lib/nativePush'
import { starteAktualisierung } from './lib/aktualisieren'

if (isNative) import('./lib/nativ').then(m => m.starte())
starteAktualisierung()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)
