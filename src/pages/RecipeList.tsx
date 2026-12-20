import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApp } from '../lib/session'
import RecipeImage from '../components/RecipeImage'

function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l')
}

export default function RecipeList() {
  const { recipes, groups } = useApp()
  const [params, setParams] = useSearchParams()
  const groupId = params.get('group')
  const [q, setQ] = useState('')

  const shown = useMemo(() => {
    const nq = norm(q.trim())
    return recipes.filter((r) => {
      if (groupId && !r.recipe_group_items?.some((g) => g.group_id === groupId)) return false
      if (!nq) return true
      const hay = norm(
        [r.title, r.description ?? '', ...r.ingredients.map((i) => i.name), r.translations?.en?.title ?? '', r.translations?.pl?.title ?? ''].join(' '),
      )
      return hay.includes(nq)
    })
  }, [recipes, groupId, q])

  return (
    <main className="page">
      <header className="page-head">
        <h1>Recipes</h1>
        <Link to="/add" className="btn primary small">Add</Link>
      </header>
      <input
        type="search"
        className="search"
        placeholder="Search recipes or ingredients"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="chips" role="tablist">
        <button className={`chip ${!groupId ? 'on' : ''}`} onClick={() => setParams({})}>All</button>
        {groups.map((g) => (
          <button
            key={g.id}
            className={`chip ${groupId === g.id ? 'on' : ''}`}
            onClick={() => setParams(groupId === g.id ? {} : { group: g.id })}
          >
            {g.emoji} {g.name}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="empty">
          <p>{recipes.length === 0 ? 'No recipes yet. Add your first one!' : 'Nothing matches.'}</p>
          {recipes.length === 0 && <Link to="/add" className="btn primary">Add a recipe</Link>}
        </div>
      ) : (
        <ul className="grid">
          {shown.map((r) => (
            <li key={r.id}>
              <Link to={`/recipe/${r.id}`} className="recipe-card">
                <RecipeImage path={r.image_path} alt="" className="thumb" />
                <div className="recipe-card-body">
                  <strong>{r.title}</strong>
                  <span className="muted small">
                    {r.servings} serv.
                    {(r.prep_minutes || r.cook_minutes) ? ` · ${(r.prep_minutes ?? 0) + (r.cook_minutes ?? 0)} min` : ''}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
