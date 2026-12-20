import type { Cuisine } from './cuisine'

export type Lang = 'pl' | 'en'

export interface Ingredient {
  qty: number | null
  unit: string | null
  name: string
  note?: string | null
}

export interface Household {
  id: string
  name: string
  invite_code: string
}

export interface RecipeGroup {
  id: string
  household_id: string
  name: string
  emoji: string | null
  sort_order: number
}

export interface Recipe {
  id: string
  household_id: string
  title: string
  description: string | null
  servings: number
  prep_minutes: number | null
  cook_minutes: number | null
  ingredients: Ingredient[]
  steps: string[]
  language: Lang
  cuisine: Cuisine | null
  translations: Partial<Record<Lang, Pick<Recipe, 'title' | 'description' | 'ingredients' | 'steps'>>>
  source_url: string | null
  image_path: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  recipe_group_items?: { group_id: string }[]
}

export type RecipeDraft = Omit<
  Recipe,
  'id' | 'household_id' | 'created_by' | 'created_at' | 'updated_at' | 'translations' | 'recipe_group_items'
>
