import { useEffect, useState } from 'react'
import { useApp } from '../lib/session'
import { listMembers } from '../lib/api'
import { supabase } from '../lib/supabase'

interface Member { user_id: string; display_name: string | null }

export default function Settings() {
  const { household, session } = useApp()
  const [members, setMembers] = useState<Member[]>([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (household) listMembers(household.id).then(setMembers).catch(console.error)
  }, [household])

  if (!household) return null

  async function share() {
    const text = `Join our Home Hub kitchen with code ${household!.invite_code}: ${location.origin}`
    if (navigator.share) {
      await navigator.share({ text }).catch(() => {})
    } else {
      await navigator.clipboard.writeText(household!.invite_code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <main className="page">
      <h1>{household.name}</h1>
      <section className="card stack">
        <h2>Invite your partner</h2>
        <p className="muted">They create an account, pick "Join your partner" and type this code.</p>
        <div className="invite-code">{household.invite_code}</div>
        <button className="btn" onClick={share}>{copied ? 'Copied!' : 'Share code'}</button>
      </section>
      <section className="card">
        <h2>Who's here</h2>
        <ul className="plain">
          {members.map((m) => (
            <li key={m.user_id}>
              👤 {m.display_name || 'Someone'} {m.user_id === session?.user.id && <span className="muted">(you)</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>Install on iPhone</h2>
        <p className="muted">
          Open this page in Safari, tap the Share button, then "Add to Home Screen". The app then opens full screen like a
          normal app.
        </p>
      </section>
      <p className="muted small">Signed in as {session?.user.email}</p>
      <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </main>
  )
}
