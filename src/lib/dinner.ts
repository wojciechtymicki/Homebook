// "What's for dinner?": the roulette filter and the quiz's suggestions. Pure logic, no React.
import { CUISINES, type Cuisine } from './cuisine'
import { normalize } from './text'
import type { Recipe, RecipeGroup } from './types'

export function pickRandom<T>(items: T[], rand: () => number = Math.random): T | null {
  if (!items.length) return null
  return items[Math.min(items.length - 1, Math.floor(rand() * items.length))]
}

const inGroup = (r: Recipe, groupId: string) => !!r.recipe_group_items?.some((g) => g.group_id === groupId)

export function filterRecipes(recipes: Recipe[], f: { groupId: string | null; cuisine: Cuisine | null }): Recipe[] {
  return recipes.filter((r) => (!f.groupId || inGroup(r, f.groupId)) && (!f.cuisine || r.cuisine === f.cuisine))
}

export type Effort = 'easy' | 'normal' | 'big'

export function effortOf(r: Recipe): Effort {
  const ing = r.ingredients.length
  const steps = r.steps.length
  if (ing > 12 || steps > 8) return 'big'
  if (ing <= 8 && steps <= 5) return 'easy'
  return 'normal'
}

export interface QuizAnswers {
  maxMinutes: 15 | 30 | 60 | null
  cuisine: Cuisine | null
  groupId: string | null
  effort: Effort | null
  useUp: string
  avoid: string
}

export interface Suggestion {
  recipe: Recipe
  reason: string
}

export interface QuizResult {
  suggestions: Suggestion[]
  relax: { answer: keyof QuizAnswers; message: string } | null
}

/** Words of 3+ letters, normalized. */
function words(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3)
}

/** A rough Polish stem, so "pieczarki" finds "pieczarkami" and "kurczak" finds "kurczaka". */
function stem(word: string): string {
  const w = normalize(word)
  if (w.length >= 5) return w.slice(0, w.length - 2)
  if (w.length === 4) return w.slice(0, 3)
  return w
}

function mentions(r: Recipe, word: string): boolean {
  const s = stem(word)
  return r.ingredients.some((ing) => normalize(ing.name).split(/[^a-z0-9]+/).some((t) => t.startsWith(s)))
}

function totalMinutes(r: Recipe): number | null {
  if (r.prep_minutes == null && r.cook_minutes == null) return null
  return (r.prep_minutes ?? 0) + (r.cook_minutes ?? 0)
}

type Strict = 'maxMinutes' | 'cuisine' | 'groupId' | 'avoid'

function hiddenBy(r: Recipe, a: QuizAnswers): Strict[] {
  const why: Strict[] = []
  const total = totalMinutes(r)
  if (a.maxMinutes != null && total != null && total > a.maxMinutes) why.push('maxMinutes')
  if (a.cuisine && r.cuisine !== a.cuisine) why.push('cuisine')
  if (a.groupId && !inGroup(r, a.groupId)) why.push('groupId')
  if (words(a.avoid).some((w) => mentions(r, w))) why.push('avoid')
  return why
}

const RELAX: Record<Strict, string> = {
  maxMinutes: 'Nothing fits. Try without the time limit?',
  cuisine: 'Nothing fits. Try without the cuisine?',
  groupId: 'Nothing fits. Try without the kind of meal?',
  avoid: 'Nothing fits. Try without the avoid list?',
}

export function suggestDinner(recipes: Recipe[], answers: QuizAnswers, groups: RecipeGroup[]): QuizResult {
  const useUp = words(answers.useUp)
  const scored = recipes
    .filter((r) => hiddenBy(r, answers).length === 0)
    .map((r) => {
      const reasons: string[] = []
      let score = 0
      const total = totalMinutes(r)
      if (answers.maxMinutes != null) {
        if (total != null) {
          score += 2
          reasons.push(`${total} min`)
        } else reasons.push('time unknown')
      }
      if (answers.cuisine) reasons.push(CUISINES.find((c) => c.key === answers.cuisine)?.label ?? answers.cuisine)
      if (answers.groupId) {
        const g = groups.find((x) => x.id === answers.groupId)
        if (g) reasons.push(g.name)
      }
      if (answers.effort && effortOf(r) === answers.effort) {
        score += 1
        if (answers.effort === 'easy') reasons.push('quick')
        if (answers.effort === 'big') reasons.push('a proper cook')
      }
      const used = useUp.filter((w) => mentions(r, w))
      score += used.length
      if (used.length) reasons.push(`uses ${used.join(', ')}`)
      return { recipe: r, score, reason: reasons.join(', ') || 'from your recipes' }
    })
    .sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title, 'pl'))

  const suggestions = scored.slice(0, 3).map(({ recipe, reason }) => ({ recipe, reason }))
  if (suggestions.length || !recipes.length) return { suggestions, relax: null }

  // Nothing fits: point at the strict answer that hides the most recipes on its own.
  const counts = new Map<Strict, number>()
  for (const r of recipes) for (const why of hiddenBy(r, answers)) counts.set(why, (counts.get(why) ?? 0) + 1)
  const worst = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  return { suggestions, relax: worst ? { answer: worst[0], message: RELAX[worst[0]] } : null }
}
