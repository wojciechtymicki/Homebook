import { useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useApp } from '../lib/session'
import { deleteRecipe, requestTranslation, toggleGroup } from '../lib/api'
import { formatIngredient } from '../lib/ingredients'
import RecipeImage from '../components/RecipeImage'
import ServingsStepper from '../components/ServingsStepper'
import { cuisineLabel } from '../lib/cuisine'
import { clampServings, scaleFactor } from '../lib/shopping'
import { otherLang, startTranslation, translationState, useTranslationStore } from '../lib/translation'
import type { Lang } from '../lib/types'

export default function RecipeView() {
  const { id } = useParams()
  const nav = useNavigate()
  const { recipes, groups, refresh } = useApp()
  const r = recipes.find((x) => x.id === id)
  const [servings, setServings] = useState<number | null>(null)
  const [lang, setLang] = useState<Lang | null>(null)
  const store = useTranslationStore()
  if (!r) return <main className="page"><p>Recipe not found.</p><Link to="/">Back</Link></main>

  const shownServings = servings ?? clampServings(r.servings || 1)
  const factor = scaleFactor(r.servings, shownServings)
  const cuisine = cuisineLabel(r.cuisine)
  const shownLang = lang ?? r.language
  const other = otherLang(r.language)
  const tState = translationState(r, store.running, store.failed)
  const t = shownLang === other ? r.translations?.[other] : undefined
  const showingOther = shownLang === other
  const text = t ?? r
  const inGroup = new Set(r.recipe_group_items?.map((g) => g.group_id))

  async function onToggle(groupId: string) {
    await toggleGroup(r!.id, groupId, !inGroup.has(groupId))
    await refresh()
  }

  function translate() {
    startTranslation(r!.id, () => requestTranslation(r!.id), () => void refresh())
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
      <div className="lang-toggle" role="group" aria-label="Language">
        {(['pl', 'en'] as Lang[]).map((l) => (
          <button key={l} className={`chip ${shownLang === l ? 'on' : ''}`} onClick={() => setLang(l)}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
      {showingOther && !t && (
        <div className="notice">
          {tState.status === 'running' && (
            <span className="busy"><span className="spinner small-spinner" /> Translating…</span>
          )}
          {tState.status === 'failed' && (
            <>
              <p className="error">{tState.message}</p>
              <button className="btn small" onClick={translate}>Try again</button>
            </>
          )}
          {tState.status === 'none' && (
            <>
              <p>No {other === 'en' ? 'English' : 'Polish'} version yet.</p>
              <button className="btn small primary" onClick={translate}>Translate</button>
            </>
          )}
        </div>
      )}
      <h1>{text.title}</h1>
      {text.description && <p className="muted">{text.description}</p>}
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
          {text.ingredients.map((ing, i) => (
            <li key={i}>{formatIngredient(ing, factor)}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Steps</h2>
        <ol className="steps">
          {text.steps.map((s, i) => (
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
