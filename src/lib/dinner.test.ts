import { describe, expect, it } from 'vitest'
import { effortOf, filterRecipes, pickRandom, suggestDinner, type QuizAnswers } from './dinner'
import type { Recipe, RecipeGroup } from './types'

let n = 0
function recipe(over: Partial<Recipe> & { ingredientNames?: string[]; groups?: string[]; stepCount?: number } = {}): Recipe {
  const { ingredientNames = ['mąka'], groups = [], stepCount = 2, ...rest } = over
  n += 1
  return {
    id: `r${n}`,
    title: `Recipe ${n}`,
    language: 'pl',
    cuisine: null,
    servings: 2,
    prep_minutes: null,
    cook_minutes: null,
    ingredients: ingredientNames.map((name) => ({ qty: null, unit: null, name })),
    steps: Array.from({ length: stepCount }, (_, i) => `step ${i}`),
    recipe_group_items: groups.map((group_id) => ({ group_id })),
    translations: {},
    ...rest,
  } as Recipe
}

const keto: RecipeGroup = { id: 'g-keto', household_id: 'h', name: 'Keto', emoji: '🥑', sort_order: 1 }
const lunch: RecipeGroup = { id: 'g-lunch', household_id: 'h', name: 'Lunch', emoji: '🥪', sort_order: 2 }
const groups = [keto, lunch]

const skipAll: QuizAnswers = { maxMinutes: null, cuisine: null, groupId: null, effort: null, useUp: '', avoid: '' }

describe('pickRandom', () => {
  it('returns null for nothing', () => expect(pickRandom([])).toBeNull())
  it('uses the random number to choose', () => expect(pickRandom(['a', 'b', 'c'], () => 0.99)).toBe('c'))
})

describe('filterRecipes', () => {
  const a = recipe({ groups: ['g-keto'], cuisine: 'polish' })
  const b = recipe({ groups: ['g-lunch'], cuisine: 'italian' })
  it('keeps everything with no filter', () => expect(filterRecipes([a, b], { groupId: null, cuisine: null })).toEqual([a, b]))
  it('filters by group', () => expect(filterRecipes([a, b], { groupId: 'g-lunch', cuisine: null })).toEqual([b]))
  it('filters by cuisine', () => expect(filterRecipes([a, b], { groupId: null, cuisine: 'polish' })).toEqual([a]))
})

describe('effortOf', () => {
  const names = (k: number) => Array.from({ length: k }, (_, i) => `item ${i}`)
  it('8 ingredients and 5 steps is easy', () => expect(effortOf(recipe({ ingredientNames: names(8), stepCount: 5 }))).toBe('easy'))
  it('13 ingredients is big', () => expect(effortOf(recipe({ ingredientNames: names(13), stepCount: 3 }))).toBe('big'))
  it('9 steps is big', () => expect(effortOf(recipe({ ingredientNames: names(3), stepCount: 9 }))).toBe('big'))
  it('in between is normal', () => expect(effortOf(recipe({ ingredientNames: names(10), stepCount: 6 }))).toBe('normal'))
})

describe('suggestDinner', () => {
  it('with every question skipped, offers three recipes by title', () => {
    const rs = ['Pierogi', 'Bigos', 'Żurek', 'Barszcz', 'Gulasz'].map((title) => recipe({ title }))
    const res = suggestDinner(rs, skipAll, groups)
    expect(res.suggestions.map((s) => s.recipe.title)).toEqual(['Barszcz', 'Bigos', 'Gulasz'])
    expect(res.suggestions.every((s) => s.reason === 'from your recipes')).toBe(true)
    expect(res.relax).toBeNull()
  })

  it('a time limit hides slower recipes and ranks known times above unknown', () => {
    const slow = recipe({ title: 'A slow', prep_minutes: 15, cook_minutes: 30 })
    const quick = recipe({ title: 'B quick', prep_minutes: 5, cook_minutes: 15 })
    const unknown = recipe({ title: 'A unknown' })
    const res = suggestDinner([slow, quick, unknown], { ...skipAll, maxMinutes: 30 }, groups)
    expect(res.suggestions.map((s) => s.recipe.id)).toEqual([quick.id, unknown.id])
    expect(res.suggestions[0].reason).toBe('20 min')
    expect(res.suggestions[1].reason).toBe('time unknown')
  })

  it('avoids a word in another grammatical form', () => {
    const mushrooms = recipe({ ingredientNames: ['pieczarkami'] })
    const plain = recipe({ ingredientNames: ['ziemniaki'] })
    const res = suggestDinner([mushrooms, plain], { ...skipAll, avoid: 'pieczarki' }, groups)
    expect(res.suggestions.map((s) => s.recipe.id)).toEqual([plain.id])
  })

  it('ranks recipes that use up what is in the fridge first', () => {
    const other = recipe({ title: 'A other', ingredientNames: ['makaron'] })
    const chicken = recipe({ title: 'Z chicken', ingredientNames: ['pierś z kurczaka', 'ryżu'] })
    const res = suggestDinner([other, chicken], { ...skipAll, useUp: 'kurczak, ryż' }, groups)
    expect(res.suggestions[0].recipe.id).toBe(chicken.id)
    expect(res.suggestions[0].reason).toContain('uses')
  })

  it('names the answer to drop when nothing fits', () => {
    const rs = [
      recipe({ groups: ['g-keto'], prep_minutes: 20, cook_minutes: 20 }),
      recipe({ groups: ['g-lunch'], prep_minutes: 30, cook_minutes: 30 }),
      recipe({ groups: ['g-lunch'], prep_minutes: 10, cook_minutes: 50 }),
    ]
    const res = suggestDinner(rs, { ...skipAll, groupId: 'g-keto', maxMinutes: 15 }, groups)
    expect(res.suggestions).toEqual([])
    expect(res.relax?.answer).toBe('maxMinutes')
    expect(res.relax?.message).toBe('Nothing fits. Try without the time limit?')
  })

  it('suggests nothing and no relaxing in an empty kitchen', () => {
    expect(suggestDinner([], { ...skipAll, maxMinutes: 15 }, groups)).toEqual({ suggestions: [], relax: null })
  })

  it('mentions the chosen cuisine and kind of meal in the reason', () => {
    const r = recipe({ cuisine: 'polish', groups: ['g-lunch'] })
    const res = suggestDinner([r], { ...skipAll, cuisine: 'polish', groupId: 'g-lunch' }, groups)
    expect(res.suggestions[0].reason).toBe('Polish, Lunch')
  })
})
