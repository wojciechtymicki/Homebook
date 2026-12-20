import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../lib/session'
import { createGroup, deleteGroup, updateGroup } from '../lib/api'

export default function Groups() {
  const { household, groups, recipes, refresh } = useApp()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const count = (gid: string) => recipes.filter((r) => r.recipe_group_items?.some((g) => g.group_id === gid)).length

  async function wrap(fn: () => Promise<void>) {
    setErr(null)
    try {
      await fn()
      await refresh()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  function add(e: FormEvent) {
    e.preventDefault()
    if (!household || !name.trim()) return
    wrap(async () => {
      await createGroup(household.id, name.trim(), emoji.trim() || null, groups.length)
      setName('')
      setEmoji('')
    })
  }

  return (
    <main className="page">
      <h1>Groups</h1>
      <ul className="list">
        {groups.map((g) => (
          <li key={g.id}>
            <Link to={`/?group=${g.id}`} className="list-main">
              <span className="emoji">{g.emoji ?? '📁'}</span>
              <span>{g.name}</span>
              <span className="muted small">{count(g.id)}</span>
            </Link>
            <button
              className="btn link small"
              onClick={() => {
                const n = prompt('Rename group', g.name)
                if (n && n.trim()) wrap(() => updateGroup(g.id, { name: n.trim() }))
              }}
            >
              Rename
            </button>
            <button
              className="btn link small danger-text"
              onClick={() => confirm(`Delete group "${g.name}"? Recipes stay.`) && wrap(() => deleteGroup(g.id))}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <form className="card row-form" onSubmit={add}>
        <input className="emoji-input" value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="🍰" aria-label="Emoji" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New group, e.g. Desserts" />
        <button className="btn primary small">Add</button>
      </form>
      {err && <p className="notice error">{err}</p>}
    </main>
  )
}
