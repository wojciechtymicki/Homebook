import { useApp } from '../lib/session'

// Prototype: no sign-in and no sharing yet, so no invite code, members or sign-out here
// (signing out would lose this device's kitchen).
export default function Settings() {
  const { household } = useApp()
  if (!household) return null

  return (
    <main className="page">
      <h1>{household.name}</h1>
      <section className="card">
        <h2>Install on iPhone</h2>
        <p className="muted">
          Open this page in Safari, tap the Share button, then "Add to Home Screen". The app then opens full screen like a
          normal app.
        </p>
      </section>
      <p className="muted small">Prototype: this kitchen lives only in this app on this phone.</p>
    </main>
  )
}
