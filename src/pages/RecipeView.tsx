import { useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useApp } from '../lib/session'
import { deleteRecipe, toggleGroup } from '../lib/api'
import { formatIngredient } from '../lib/ingredients'
import RecipeImage from '../components/RecipeImage'
import ServingsStepper from '../components/ServingsStepper'
import { cuisineLabel } from '../lib/cuisine'
import { clampServings, scaleFactor } from '../lib/shopping'

export default function RecipeView() {
  const { id } = useParams()
  const nav = useNavigate()
  const { recipes, groups, refresh } = useApp()
  const r = recipes.find((x) => x.id === id)
  const [servings, setServings] = useState<number | null>(null)
  if (!r) return <main className="page"><p>Recipe not found.</p><Link to="/">Back</Link></main>

  const shownServings = servings ?? clampServings(r.servings || 1)
  const factor = scaleFactor(r.servings, shownServings)
  const cuisine = cuisineLabel(r.cuisine)
  const inGroup = new Set(r.recipe_group_items?.map((g) => g.group_id))

  async function onToggle(groupId: string) {
    await toggleGroup(r!.id, groupId, !inGroup.has(groupId))
    await refresh()
  }

  async function onDelete() {
    if (!confirm(`Delete "${r!.title}"?`)) return
    await deleteRecipe(r!)
    await refresh()
    nav('/', { replace: true })
  }

  return (
    <main className="page recipe">
      <header className="page-head">
        <button className="btn link" onClick={() => nav(-1)}>‹ Back</button>
        <Link to={`/recipe/${r.id}/edit`} className="btn small">Edit</Link>
      </header>
      <RecipeImage path={r.image_path} alt={r.title} className="hero" />
      <h1>{r.title}</h1>
      {r.description && <p className="muted">{r.description}</p>}
      <div className="meta">
        {r.prep_minutes ? <span>🔪 {r.prep_minutes} min</span> : null}
        {r.cook_minutes ? <span>🔥 {r.cook_minutes} min</span> : null}
        {cuisine && <span className="cuisine-tag">{cuisine}</span>}
      </div>
      <div className="chips">
        {groups.map((g) => (
          <button key={g.id} className={`chip ${inGroup.has(g.id) ? 'on' : ''}`} onClick={() => onToggle(g.id)}>
            {g.emoji} {g.name}
          </button>
        ))}
      </div>

      <section>
        <div className="section-head">
          <h2>Ingredients</h2>
          <Link to={`/recipe/${r.id}/shopping?servings=${shownServings}`} className="btn small">🛒 Shopping list</Link>
        </div>
        <ServingsStepper value={shownServings} onChange={setServings} />
        <ul className="ingredients">
          {r.ingredients.map((ing, i) => (
            <li key={i}>{formatIngredient(ing, factor)}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Steps</h2>
        <ol className="steps">
          {r.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </section>

      {r.source_url && (
        <p className="small">
          Source: <a href={r.source_url} target="_blank" rel="noreferrer">{new URL(r.source_url).hostname}</a>
        </p>
      )}
      <button className="btn danger" onClick={onDelete}>Delete recipe</button>
    </main>
  )
}
