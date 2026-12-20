import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { boardScenario, createBoardClient } from '../board/client'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// Screen board (dev only): inside screen-board/board.html the app talks to an in-memory stand-in, never the real project.
const board = import.meta.env.DEV ? boardScenario() : null

export const isConfigured = import.meta.env.DEV && board ? board !== 'unconfigured' : Boolean(url && key)

export const supabase: SupabaseClient =
  import.meta.env.DEV && board
    ? createBoardClient(board)
    : createClient(url ?? 'http://localhost:54321', key ?? 'missing-key', {
        auth: { persistSession: true, autoRefreshToken: true },
      })
