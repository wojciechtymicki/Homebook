import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../lib/session'
import { CUISINES, type Cuisine } from '../lib/cuisine'
import { filterRecipes, pickRandom } from '../lib/dinner'
import type { Recipe } from '../lib/types'

const MAX_SLICES = 12
const SPIN_MS = 3000

/** Up to 12 names for the wheel, always including the winner, in random order. */
function wheelFor(pool: Recipe[], winner: Recipe): Recipe[] {
  const others = pool.filter((r) => r.id !== winner.id).sort(() => Math.random() - 0.5).slice(0, MAX_SLICES - 1)
  const at = Math.floor(Math.random() * (others.length + 1))
  return [...others.slice(0, at), winner, ...others.slice(at)]
}

export default function Roulette() {
  const { recipes, groups } = useApp()
  const [groupId, setGroupId] = useState<string | null>(null)
  const [cuisine, setCuisine] = useState<Cuisine | null>(null)
  const [wheel, setWheel] = useState<Recipe[]>([])
  const [winner, setWinner] = useState<Recipe | null>(null)
  const [angle, setAngle] = useState(0)
  const [spinning, setSpinning] = useState(false)

  const pool = filterRecipes(recipes, { groupId, cuisine })
  const presentCuisines = CUISINES.filter((c) => recipes.some((r) => r.cuisine === c.key))

  function reset() {
    setWinner(null)
    setWheel([])
  }

  function spin() {
    const w = pickRandom(pool)
    if (!w) return
    const names = wheelFor(pool, w)
    const slice = 360 / names.length
    const index = names.indexOf(w)
    // land the winner's slice under the pointer at the top, after a few full turns
    const target = 360 - (index + 0.5) * slice
    const turns = Math.ceil(angle / 360) * 360 + 5 * 360
    setWheel(names)
    setWinner(null)
    setSpinning(true)
    setAngle(turns + target)
    setTimeout(() => {
      setSpinning(false)
      setWinner(w)
    }, SPIN_MS)
  }

  const filters = (
    <>
      <div className="chips">
        <button className={`chip ${!groupId ? 'on' : ''}`} onClick={() => { setGroupId(null); reset() }}>All</button>
        {groups.map((g) => (
          <button key={g.id} className={`chip ${groupId === g.id ? 'on' : ''}`} onClick={() => { setGroupId(g.id); reset() }}>
            {g.emoji} {g.name}
          </button>
        ))}
      </div>
      {presentCuisines.length > 0 && (
        <div className="chips">
          <button className={`chip ${!cuisine ? 'on' : ''}`} onClick={() => { setCuisine(null); reset() }}>Any cuisine</button>
          {presentCuisines.map((c) => (
            <button key={c.key} className={`chip ${cuisine === c.key ? 'on' : ''}`} onClick={() => { setCuisine(c.key); reset() }}>
              {c.flag} {c.label}
            </button>
          ))}
        </div>
      )}
    </>
  )

  if (!recipes.length) return <p className="notice">Add a recipe first.</p>
  if (!pool.length) return <>{filters}<p className="notice">Nothing matches these filters.</p></>
  if (pool.length === 1) {
    return (
      <>
        {filters}
        <div className="card stack">
          <p>Only one recipe here: <strong>{pool[0].title}</strong></p>
          <Link className="btn primary" to={`/recipe/${pool[0].id}`}>Open recipe</Link>
        </div>
      </>
    )
  }

  const slice = 360 / Math.max(1, wheel.length)
  return (
    <>
      {filters}
      <div className="wheel-wrap">
        <div className="wheel-pointer" aria-hidden>▼</div>
        <div
          className={`wheel ${spinning ? 'spinning' : ''}`}
          style={{
            transform: `rotate(${angle}deg)`,
            background: wheel.length
              ? `conic-gradient(${wheel.map((_, i) => `${i % 2 ? 'var(--card)' : 'var(--accent-soft)'} ${i * slice}deg ${(i + 1) * slice}deg`).join(', ')})`
              : undefined,
          }}
          aria-hidden
        >
          {wheel.map((r, i) => (
            <span key={r.id} className="wheel-label" style={{ transform: `rotate(${(i + 0.5) * slice - 90}deg)` }}>
              {r.title}
            </span>
          ))}
          {!wheel.length && <span className="wheel-empty">🎲</span>}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{winner ? `Tonight: ${winner.title}` : spinning ? 'Spinning…' : ''}</p>
      {winner && <h2 className="winner">🍽️ {winner.title}</h2>}
      <div className="row2">
        {winner && <Link className="btn primary" to={`/recipe/${winner.id}`}>Open recipe</Link>}
        <button className={`btn ${winner ? '' : 'primary'}`} onClick={spin} disabled={spinning}>
          {winner ? 'Spin again' : spinning ? 'Spinning…' : 'Spin'}
        </button>
      </div>
    </>
  )
}
