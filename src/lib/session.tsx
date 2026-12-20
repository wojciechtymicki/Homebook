import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { createHousehold, getMyHousehold, listGroups, listRecipes } from './api'
import { ensureHousehold, ensureSession, keepSameUser } from './bootstrap'
import type { Household, Recipe, RecipeGroup } from './types'

interface AppState {
  session: Session | null
  household: Household | null
  recipes: Recipe[]
  groups: RecipeGroup[]
  loading: boolean
  refresh: () => Promise<void>
  /** Prototype: why the app couldn't start (e.g. anonymous sign-ins switched off). */
  startError: string | null
  retry: () => void
}

const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [household, setHousehold] = useState<Household | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [groups, setGroups] = useState<RecipeGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [startError, setStartError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Prototype: no sign-in screen. Reuse this device's session or start an anonymous one.
  useEffect(() => {
    let cancelled = false
    ensureSession(supabase.auth)
      .then((s) => !cancelled && setSession((current) => keepSameUser(current, s)))
      .catch((e: Error) => !cancelled && setStartError(e.message))
      .finally(() => !cancelled && setAuthReady(true))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession((current) => keepSameUser(current, s))
      // without sign-in there is no way back to a lost session; say so instead of spinning forever
      if (event === 'SIGNED_OUT') {
        setStartError("This phone's session has ended, so its kitchen can't be opened. Retry starts a new, empty kitchen.")
      }
    })
    return () => {
      cancelled = true
      data.subscription.unsubscribe()
    }
  }, [attempt])

  const retry = useCallback(() => {
    setStartError(null)
    setAuthReady(false)
    setAttempt((n) => n + 1)
  }, [])

  const refresh = useCallback(async () => {
    if (!session) {
      setHousehold(null)
      setRecipes([])
      setGroups([])
      return
    }
    const h = await ensureHousehold(getMyHousehold, createHousehold)
    setHousehold(h)
    const [r, g] = await Promise.all([listRecipes(h.id), listGroups(h.id)])
    setRecipes(r)
    setGroups(g)
  }, [session])

  useEffect(() => {
    if (!authReady) return
    setLoading(true)
    refresh()
      .catch((e: Error) => {
        console.error(e)
        setStartError(e.message)
      })
      .finally(() => setLoading(false))
  }, [authReady, refresh])

  // live sync: when the other phone changes something, reload
  useEffect(() => {
    if (!household) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const reload = () => {
      clearTimeout(timer)
      timer = setTimeout(() => refresh().catch(console.error), 300)
    }
    const channel = supabase
      .channel(`household-${household.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipes', filter: `household_id=eq.${household.id}` }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_groups', filter: `household_id=eq.${household.id}` }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_group_items' }, reload)
      .subscribe()
    const onVisible = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
  }, [household, refresh])

  return (
    <Ctx.Provider value={{ session, household, recipes, groups, loading: !authReady || loading, refresh, startError, retry }}>
      {children}
    </Ctx.Provider>
  )
}

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside AppProvider')
  return v
}
