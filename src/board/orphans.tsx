// Screen board (dev only): mounts screens that exist in code but no route reaches (?screen=<name>),
// so the board can still show them. Only used when boardScenario() is set, and only in dev.
import type { ReactNode } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AppProvider } from '../lib/session'
import Login from '../pages/Login'
import Setup from '../pages/Setup'
import { boardScenario } from './client'

const ORPHANS: Record<string, () => ReactNode> = {
  login: () => <Login />,
  setup: () => <Setup />,
}

export function boardOrphan(): ReactNode | null {
  if (!boardScenario()) return null
  const screen = new URLSearchParams(location.search).get('screen')
  const render = screen ? ORPHANS[screen] : undefined
  if (!render) return null
  return (
    <BrowserRouter>
      <AppProvider>{render()}</AppProvider>
    </BrowserRouter>
  )
}
