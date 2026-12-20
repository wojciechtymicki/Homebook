import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../lib/session'
import { importFromPhotos, importFromUrl } from '../lib/api'

// Prototype: exactly two ways to add a recipe. Every import opens as a draft to check before saving.
export default function Import() {
  const { household } = useApp()
  const nav = useNavigate()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function run(label: string, fn: () => ReturnType<typeof importFromUrl>) {
    setBusy(label)
    setErr(null)
    try {
      const draft = await fn()
      nav('/new', { state: { draft } })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function pasteUrl() {
    try {
      const text = await navigator.clipboard.readText()
      if (text) setUrl(text.trim())
    } catch {
      /* clipboard not allowed; user can paste by hand */
    }
  }

  return (
    <main className="page">
      <h1>Add a recipe</h1>

      <form
        className="card stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          if (household) run('Reading the page…', () => importFromUrl(household.id, url.trim()))
        }}
      >
        <h2>🔗 Paste a link</h2>
        <div className="row-form">
          <input type="url" required placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="button" className="btn small" onClick={pasteUrl}>Paste</button>
        </div>
        <button className="btn primary" disabled={!!busy}>Import</button>
      </form>

      <section className="card stack">
        <h2>📷 Take a picture</h2>
        <p className="muted small">A cookbook page, a handwritten card or a screenshot. Up to 4 photos of the same recipe.</p>
        <label className={`btn primary ${busy ? 'disabled' : ''}`}>
          Take or choose photos
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            disabled={!!busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []).slice(0, 4)
              e.target.value = ''
              if (files.length && household) run('Reading the photo…', () => importFromPhotos(household.id, files))
            }}
          />
        </label>
      </section>

      {busy && (
        <div className="notice busy">
          <div className="spinner small-spinner" /> {busy} This can take up to half a minute.
        </div>
      )}
      {err && <p className="notice error">{err}</p>}
    </main>
  )
}
