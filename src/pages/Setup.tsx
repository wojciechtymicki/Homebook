import { useState, type FormEvent } from 'react'
import { createHousehold, joinHousehold } from '../lib/api'
import { useApp } from '../lib/session'
import { supabase } from '../lib/supabase'

export default function Setup() {
  const { refresh } = useApp()
  const [name, setName] = useState('')
  const [kitchen, setKitchen] = useState('Our kitchen')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setErr(null)
    try {
      await fn()
      await refresh()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <h1>Set up your kitchen</h1>
      <p className="muted">One of you creates the kitchen, the other joins it with the invite code.</p>
      <label className="card">
        Your name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Wojtek" />
      </label>
      <form
        className="card stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          run(() => createHousehold(kitchen, name))
        }}
      >
        <h2>Start a new kitchen</h2>
        <input value={kitchen} onChange={(e) => setKitchen(e.target.value)} />
        <button className="btn primary" disabled={busy}>Create</button>
      </form>
      <form
        className="card stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          run(() => joinHousehold(code, name))
        }}
      >
        <h2>Join your partner</h2>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Invite code"
          autoCapitalize="characters"
          required
        />
        <button className="btn" disabled={busy}>Join</button>
      </form>
      {err && <p className="notice error">{err}</p>}
      <button className="btn link" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </main>
  )
}
