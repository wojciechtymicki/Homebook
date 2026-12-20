import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { getMyHousehold, listGroups, listRecipes } from './api'
import type { Household, Recipe, RecipeGroup } from './types'

interface AppState {
  session: Session | null
  household: Household | null
  recipes: Recipe[]
  groups: RecipeGroup[]
  loading: boolean
  refresh: () => Promise<void>
}

const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [household, setHousehold] = useState<Household | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [groups, setGroups] = useState<RecipeGroup[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const refresh = useCallback(async () => {
    if (!session) {
      setHousehold(null)
      setRecipes([])
      setGroups([])
      return
    }
    const h = await getMyHousehold()
    setHousehold(h)
    if (h) {
      const [r, g] = await Promise.all([listRecipes(h.id), listGroups(h.id)])
      setRecipes(r)
      setGroups(g)
    }
  }, [session])

  useEffect(() => {
    if (!authReady) return
    setLoading(true)
    refresh()
      .catch((e) => console.error(e))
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
    <Ctx.Provider value={{ session, household, recipes, groups, loading: !authReady || loading, refresh }}>
      {children}
    </Ctx.Provider>
  )
}

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside AppProvider')
  return v
}
