// Prototype start-up: no sign-in screen. Each device gets an anonymous Supabase account
// and its own kitchen, so row-level security works exactly as for signed-in users.
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { Household } from './types'

const ANON_OFF = "Can't start the app: anonymous sign-ins are off in Supabase."

export async function ensureSession(
  auth: Pick<SupabaseClient['auth'], 'getSession' | 'signInAnonymously'>,
): Promise<Session> {
  const { data, error } = await auth.getSession()
  if (data.session) return data.session
  // A stored session that failed to refresh (offline, server hiccup) must not be replaced
  // by a new anonymous account: that would silently swap this phone's kitchen for an empty one.
  if (error) throw new Error("Couldn't reach the server to open your kitchen. Check your connection and tap Retry.")
  const res = await auth.signInAnonymously()
  if (res.error || !res.data.session) {
    const message = res.error?.message ?? 'Could not start a session.'
    throw new Error(/anonymous/i.test(message) ? ANON_OFF : message)
  }
  return res.data.session
}

export async function ensureHousehold(
  getMine: () => Promise<Household | null>,
  create: (name: string, displayName: string) => Promise<unknown>,
): Promise<Household> {
  const existing = await getMine()
  if (existing) return existing
  await create('My kitchen', 'Me')
  const created = await getMine()
  if (!created) throw new Error('Could not create your kitchen.')
  return created
}
