import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../lib/session'
import { CUISINES } from '../lib/cuisine'
import { suggestDinner, type QuizAnswers } from '../lib/dinner'

const EMPTY: QuizAnswers = { maxMinutes: null, cuisine: null, groupId: null, effort: null, useUp: '', avoid: '' }
const STEPS = 6

export default function DinnerQuiz() {
  const { recipes, groups } = useApp()
  const [step, setStep] = useState(0)
  const [a, setA] = useState<QuizAnswers>(EMPTY)

  const next = () => setStep((s) => s + 1)
  const answer = (patch: Partial<QuizAnswers>) => {
    setA({ ...a, ...patch })
    next()
  }
  const presentCuisines = CUISINES.filter((c) => recipes.some((r) => r.cuisine === c.key))

  if (step >= STEPS) {
    const res = suggestDinner(recipes, a, groups)
    return (
      <div className="stack">
        {res.suggestions.map((s) => (
          <div key={s.recipe.id} className="card suggestion">
            <div>
              <strong>{s.recipe.title}</strong>
              <p className="muted small">{s.reason}</p>
            </div>
            <Link className="btn small primary" to={`/recipe/${s.recipe.id}`}>Open</Link>
          </div>
        ))}
        {!res.suggestions.length && !recipes.length && <p className="notice">Add a recipe first.</p>}
        {res.relax && (
          <div className="notice stack">
            <p>{res.relax.message}</p>
            <button className="btn small" onClick={() => setA({ ...a, [res.relax!.answer]: EMPTY[res.relax!.answer] })}>
              Yes, drop it
            </button>
          </div>
        )}
        <button className="btn" onClick={() => { setA(EMPTY); setStep(0) }}>Start over</button>
      </div>
    )
  }

  const screens: { q: string; body: ReactNode }[] = [
    {
      q: 'How much time do you have?',
      body: (
        <div className="choices">
          <button className="btn" onClick={() => answer({ maxMinutes: 15 })}>15 minutes</button>
          <button className="btn" onClick={() => answer({ maxMinutes: 30 })}>30 minutes</button>
          <button className="btn" onClick={() => answer({ maxMinutes: 60 })}>1 hour</button>
          <button className="btn" onClick={() => answer({ maxMinutes: null })}>No rush</button>
        </div>
      ),
    },
    {
      q: 'What are you in the mood for?',
      body: (
        <div className="choices">
          {presentCuisines.map((c) => (
            <button key={c.key} className="btn" onClick={() => answer({ cuisine: c.key })}>{c.flag} {c.label}</button>
          ))}
          <button className="btn" onClick={() => answer({ cuisine: null })}>Any</button>
        </div>
      ),
    },
    {
      q: 'What kind of meal?',
      body: (
        <div className="choices">
          {groups.map((g) => (
            <button key={g.id} className="btn" onClick={() => answer({ groupId: g.id })}>{g.emoji} {g.name}</button>
          ))}
          <button className="btn" onClick={() => answer({ groupId: null })}>Any</button>
        </div>
      ),
    },
    {
      q: 'How much cooking?',
      body: (
        <div className="choices">
          <button className="btn" onClick={() => answer({ effort: 'easy' })}>Quick and easy</button>
          <button className="btn" onClick={() => answer({ effort: 'normal' })}>Normal</button>
          <button className="btn" onClick={() => answer({ effort: 'big' })}>I feel like cooking</button>
        </div>
      ),
    },
    {
      q: 'Anything to use up?',
      body: (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); next() }}>
          <input placeholder="e.g. kurczak, cukinia" value={a.useUp} onChange={(e) => setA({ ...a, useUp: e.target.value })} />
          <button className="btn primary">Next</button>
        </form>
      ),
    },
    {
      q: 'Anything to avoid?',
      body: (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); next() }}>
          <input placeholder="e.g. grzyby, orzechy" value={a.avoid} onChange={(e) => setA({ ...a, avoid: e.target.value })} />
          <button className="btn primary">Show ideas</button>
        </form>
      ),
    },
  ]
  const s = screens[step]

  return (
    <div className="card stack">
      <p className="muted small">Question {step + 1} of {STEPS}</p>
      <h2>{s.q}</h2>
      {s.body}
      <div className="row2">
        <button className="btn link" onClick={() => setStep((x) => Math.max(0, x - 1))} disabled={step === 0}>‹ Back</button>
        <button className="btn link" onClick={next}>Skip</button>
      </div>
    </div>
  )
}
