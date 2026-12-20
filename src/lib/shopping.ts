// Servings scaling and the per-recipe shopping list. Pure helpers, no React.
import { formatIngredient } from './ingredients'
import type { Recipe } from './types'

/** How much to multiply amounts by; 1 when the recipe has no usable servings. */
export function scaleFactor(baseServings: number | null | undefined, servings: number): number {
  return baseServings && baseServings > 0 ? servings / baseServings : 1
}

export function clampServings(n: number): number {
  if (!Number.isFinite(n)) return 1
  return Math.min(99, Math.max(1, Math.round(n)))
}

export function shoppingListText(recipe: Pick<Recipe, 'title' | 'servings' | 'ingredients'>, servings: number): string {
  const factor = scaleFactor(recipe.servings, servings)
  const lines = recipe.ingredients.map((ing) => formatIngredient(ing, factor))
  return `${recipe.title} (${servings} ${servings === 1 ? 'serving' : 'servings'})\n\n${lines.join('\n')}`
}

type TickStore = Pick<Storage, 'getItem' | 'setItem'>

/** Ticked lines are kept on this device only. */
export function loadTicks(recipeId: string, store: TickStore = localStorage): Set<number> {
  try {
    const raw = JSON.parse(store.getItem(`shopping:${recipeId}`) ?? '[]')
    return new Set(Array.isArray(raw) ? raw.filter((n) => Number.isInteger(n)) : [])
  } catch {
    return new Set()
  }
}

export function saveTicks(recipeId: string, ticks: Set<number>, store: TickStore = localStorage): void {
  store.setItem(`shopping:${recipeId}`, JSON.stringify([...ticks]))
}
