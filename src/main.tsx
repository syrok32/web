import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'

// Tailwind + токены shadcn (ADR-005) — первым: слои Tailwind ниже старого CSS вне слоёв.
import './styles/tailwind.css'

// Design system — base reset first, then the four prototype stylesheets in the
// exact order the SMIP hi-fi v3 page loaded them (cascade depends on it).
import './styles/base.css'
import './styles/dark.css'
import './styles/dark2.css'
import './styles/dark-cabinet.css'
import './styles/refine.css'
// Акцентные компоненты (shine/glow/ring/pulse) из дизайн-проекта — поверх всего.
import './styles/accents.css'

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('Root element #root not found')

createRoot(rootEl).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
