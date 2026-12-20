import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../lib/session'
import { requestTranslation, saveRecipe, uploadRecipeImage, type ImportDraft } from '../lib/api'
import { startTranslation } from '../lib/translation'
import { ingredientsToText, parseIngredientLine, parseIngredients } from '../lib/ingredients'
import type { Lang } from '../lib/types'
import { CUISINES, isCuisine, type Cuisine } from '../lib/cuisine'
import RecipeImage from '../components/RecipeImage'

function toInt(v: string): number | null {
  const n = parseInt(v, 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Blank lines separate steps; if there are none, every line is its own step. */
function splitSteps(text: string): string[] {
  const parts = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split('\n')
  return parts.map((s) => s.replace(/^\s*\d+[.)]\s*/, '').replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
}

export default function RecipeEdit() {
  const { id } = useParams()
  const nav = useNavigate()
  const { household, recipes, groups, refresh } = useApp()
  const location = useLocation()
  const imported = (location.state as { draft?: ImportDraft } | null)?.draft
  // An imported draft becomes a recipe-shaped starting point; its ingredient lines go through our parser.
  const existing = id
    ? recipes.find((r) => r.id === id)
    : imported
      ? {
          ...imported,
          servings: imported.servings ?? 2,
          ingredients: imported.ingredients.map(parseIngredientLine).filter((x) => x !== null),
          recipe_group_items: [] as { group_id: string }[],
          id: undefined,
        }
      : undefined

  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [servings, setServings] = useState(String(existing?.servings ?? 2))
  const [prep, setPrep] = useState(existing?.prep_minutes ? String(existing.prep_minutes) : '')
  const [cook, setCook] = useState(existing?.cook_minutes ? String(existing.cook_minutes) : '')
  const [ingredients, setIngredients] = useState(existing ? ingredientsToText(existing.ingredients) : '')
  const [steps, setSteps] = useState(existing ? existing.steps.join('\n\n') : '')
  const [language, setLanguage] = useState<Lang>(existing?.language ?? 'pl')
  const [cuisine, setCuisine] = useState<Cuisine | null>(existing?.cuisine ?? null)
  const [sourceUrl, setSourceUrl] = useState(existing?.source_url ?? '')
  const [imagePath, setImagePath] = useState<string | null>(existing?.image_path ?? null)
  const [groupIds, setGroupIds] = useState<string[]>(existing?.recipe_group_items?.map((g) => g.group_id) ?? [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function onPhoto(file: File | undefined) {
    if (!file || !household) return
    setBusy(true)
    try {
      setImagePath(await uploadRecipeImage(household.id, file))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!household) return
    setBusy(true)
    setErr(null)
    try {
      const savedId = await saveRecipe(
        household.id,
        {
          title: title.trim(),
          description: description.trim() || null,
          servings: toInt(servings) ?? 2,
          prep_minutes: toInt(prep),
          cook_minutes: toInt(cook),
          ingredients: parseIngredients(ingredients),
          steps: splitSteps(steps),
          language,
          cuisine,
          source_url: sourceUrl.trim() || null,
          image_path: imagePath,
        },
        groupIds,
        id,
      )
      await refresh()
      // translate in the background; the recipe page shows how it's going
      startTranslation(savedId, () => requestTranslation(savedId), () => void refresh())
      nav(`/recipe/${savedId}`, { replace: true })
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  // Prototype: recipes are only added by link or photo, so a blank editor goes back to Add.
  if (!id && !imported) return <Navigate to="/add" replace />

  return (
    <main className="page">
      <header className="page-head">
        <button type="button" className="btn link" onClick={() => nav(-1)}>Cancel</button>
        <h1 className="small-title">{id ? 'Edit recipe' : imported ? 'Check the import' : 'New recipe'}</h1>
        <span />
      </header>
      {imported && (
        <p className="notice import-badge">
          {imported.source === 'ai' ? '✨ Read by AI.' : '✅ Imported from the page.'} Check everything, then save.
        </p>
      )}
      <form className="stack" onSubmit={submit}>
        <label className="photo-pick">
          <RecipeImage path={imagePath} alt="" className="hero" />
          <span className="btn small">{imagePath ? 'Change photo' : 'Add photo'}</span>
          <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
        <label>
          Title
          <input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Short description
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="row3">
          <label>
            Servings
            <input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)} />
          </label>
          <label>
            Prep min
            <input inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value)} />
          </label>
          <label>
            Cook min
            <input inputMode="numeric" value={cook} onChange={(e) => setCook(e.target.value)} />
          </label>
        </div>
        <label>
          Ingredients <span className="muted small">one per line, e.g. "200 g mąki"</span>
          <textarea rows={8} value={ingredients} onChange={(e) => setIngredients(e.target.value)} />
        </label>
        <label>
          Steps <span className="muted small">separate steps with an empty line</span>
          <textarea rows={10} value={steps} onChange={(e) => setSteps(e.target.value)} />
        </label>
        <label>
          Cuisine
          <select value={cuisine ?? ''} onChange={(e) => setCuisine(isCuisine(e.target.value) ? e.target.value : null)}>
            <option value="">None</option>
            {CUISINES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.flag} {c.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="chips">
          <legend>Groups</legend>
          {groups.map((g) => {
            const on = groupIds.includes(g.id)
            return (
              <button
                type="button"
                key={g.id}
                className={`chip ${on ? 'on' : ''}`}
                onClick={() => setGroupIds(on ? groupIds.filter((x) => x !== g.id) : [...groupIds, g.id])}
              >
                {g.emoji} {g.name}
              </button>
            )
          })}
        </fieldset>
        <div className="row2">
          <label>
            Language
            <select value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
              <option value="pl">Polski</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            Source link
            <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" />
          </label>
        </div>
        {err && <p className="notice error">{err}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save recipe'}</button>
      </form>
    </main>
  )
}
