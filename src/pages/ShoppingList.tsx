import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useApp } from '../lib/session'
import { formatIngredient } from '../lib/ingredients'
import { clampServings, loadTicks, saveTicks, scaleFactor, shoppingListText } from '../lib/shopping'

export default function ShoppingList() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { recipes } = useApp()
  const r = recipes.find((x) => x.id === id)
  const [ticks, setTicks] = useState(() => (id ? loadTicks(id) : new Set<number>()))
  const [copied, setCopied] = useState(false)
  if (!r) return <main className="page"><p>Recipe not found.</p><Link to="/">Back</Link></main>

  const servings = clampServings(Number(params.get('servings') ?? r.servings))
  const factor = scaleFactor(r.servings, servings)
  const text = shoppingListText(r, servings)

  function toggle(i: number) {
    const next = new Set(ticks)
    if (next.has(i)) next.delete(i)
    else next.add(i)
    setTicks(next)
    saveTicks(r!.id, next)
  }

  async function copy() {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function share() {
    if (navigator.share) await navigator.share({ title: r!.title, text }).catch(() => {})
    else await copy()
  }

  return (
    <main className="page">
      <header className="page-head">
        <button className="btn link" onClick={() => nav(-1)}>‹ Back</button>
        <h1 className="small-title">Shopping list</h1>
        <span />
      </header>
      <h2>{r.title}</h2>
      <p className="muted">For {servings} {servings === 1 ? 'serving' : 'servings'}</p>
      <ul className="list shopping">
        {r.ingredients.map((ing, i) => (
          <li key={i}>
            <label className={`tick ${ticks.has(i) ? 'done' : ''}`}>
              <input type="checkbox" checked={ticks.has(i)} onChange={() => toggle(i)} />
              {formatIngredient(ing, factor)}
            </label>
          </li>
        ))}
      </ul>
      <div className="row2">
        <button className="btn primary" onClick={share}>Share</button>
        <button className="btn" onClick={copy}>{copied ? 'Copied!' : 'Copy'}</button>
      </div>
    </main>
  )
}
