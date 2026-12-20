import type { Session } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { ensureHousehold, ensureSession, keepSameUser } from './bootstrap'
import type { Household } from './types'

const session = { access_token: 't', user: { id: 'u1' } } as unknown as Session
const kitchen: Household = { id: 'h1', name: 'My kitchen', invite_code: 'ABC' }

let storedError: { message: string } | null = null

function fakeAuth(stored: Session | null, anon: { data: { session: Session | null }; error: { message: string } | null }) {
  return {
    getSession: vi.fn(async () => ({ data: { session: stored }, error: storedError })),
    signInAnonymously: vi.fn(async () => anon),
  }
}

describe('ensureSession', () => {
  it('uses the stored session without creating an account', async () => {
    const auth = fakeAuth(session, { data: { session: null }, error: null })
    await expect(ensureSession(auth as never)).resolves.toBe(session)
    expect(auth.signInAnonymously).not.toHaveBeenCalled()
  })

  it('creates an anonymous account when there is no session', async () => {
    const auth = fakeAuth(null, { data: { session }, error: null })
    await expect(ensureSession(auth as never)).resolves.toBe(session)
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1)
  })

  it('explains when anonymous sign-ins are switched off', async () => {
    const auth = fakeAuth(null, { data: { session: null }, error: { message: 'Anonymous sign-ins are disabled' } })
    await expect(ensureSession(auth as never)).rejects.toThrow(
      "Can't start the app: anonymous sign-ins are off in Supabase.",
    )
  })

  it('never replaces a session it could not restore with a new empty kitchen', async () => {
    storedError = { message: 'Failed to fetch' }
    const auth = fakeAuth(null, { data: { session }, error: null })
    await expect(ensureSession(auth as never)).rejects.toThrow("Couldn't reach the server to open your kitchen. Check your connection and tap Retry.")
    expect(auth.signInAnonymously).not.toHaveBeenCalled()
    storedError = null
  })

  it('passes other errors through', async () => {
    const auth = fakeAuth(null, { data: { session: null }, error: { message: 'Failed to fetch' } })
    await expect(ensureSession(auth as never)).rejects.toThrow('Failed to fetch')
  })
})

describe('ensureHousehold', () => {
  it('creates "My kitchen" once when there is none', async () => {
    const getMine = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(kitchen)
    const create = vi.fn(async () => 'h1')
    await expect(ensureHousehold(getMine, create)).resolves.toEqual(kitchen)
    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith('My kitchen', 'Me')
  })

  it('keeps an existing kitchen', async () => {
    const create = vi.fn()
    await expect(ensureHousehold(async () => kitchen, create)).resolves.toEqual(kitchen)
    expect(create).not.toHaveBeenCalled()
  })
})

describe('keepSameUser', () => {
  const again = { access_token: 't2', user: { id: 'u1' } } as unknown as Session
  const other = { access_token: 't3', user: { id: 'u2' } } as unknown as Session

  it('keeps the current session when the same person is reported again (app comes back into view)', () => {
    expect(keepSameUser(session, again)).toBe(session)
  })
  it('takes a different person or a sign-out', () => {
    expect(keepSameUser(session, other)).toBe(other)
    expect(keepSameUser(session, null)).toBeNull()
    expect(keepSameUser(null, session)).toBe(session)
  })
})
