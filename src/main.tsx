import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { toast } from 'sonner'
import './index.css'
import App from './App.tsx'

// Safety net: if saving something fails and that screen doesn't handle it, say so — a tap that
// silently does nothing looks like it worked.
window.addEventListener('unhandledrejection', (event) => {
  const message = event.reason instanceof Error ? event.reason.message : ''
  if (!message || event.reason.name === 'AbortError') return
  toast.error("That didn't go through", { id: 'unhandled-error', description: message })
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
