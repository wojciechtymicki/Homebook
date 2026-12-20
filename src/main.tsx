import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { boardOrphan } from './board/orphans'

// Screen board (dev only): unrouted screens mount on their own inside the board.
const orphan = import.meta.env.DEV ? boardOrphan() : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {orphan ?? <App />}
  </StrictMode>,
)
