// Shapes the AI must return, and strict checks on what it actually returned.
import { CUISINE_KEYS, isCuisine, type Cuisine } from './cuisines.ts'

export type Lang = 'pl' | 'en'

export interface Ingredient {
  qty: number | null
  unit: string | null
  name: string
  note?: string | null
}

export interface ExtractedRecipe {
  title: string
  description: string | null
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  ingredients: string[]
  steps: string[]
  language: Lang
  cuisine: Cuisine | null
}

export interface TranslatableRecipe {
  title: string
  description: string | null
  ingredients: Ingredient[]
  steps: string[]
  language: Lang
}

/** What is stored in recipes.translations[lang]. */
export interface Translation {
  title: string
  description: string | null
  ingredients: Ingredient[]
  steps: string[]
}

export interface TranslationResult {
  translation: Translation
  cuisine: Cuisine | null
}

export class RecipeReadError extends Error {}

const READ_ERROR = "Couldn't read a recipe there. Try a clearer photo or another link."
const TRANSLATE_ERROR = "Couldn't translate this recipe. Try again."

const CUISINE_FIELD = {
  anyOf: [{ type: 'string', enum: CUISINE_KEYS }, { type: 'null' }],
  description: 'The closest cuisine from the list, or null if unclear',
}

export const EXTRACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['found', 'title', 'description', 'servings', 'prep_minutes', 'cook_minutes', 'ingredients', 'steps', 'language', 'cuisine'],
  properties: {
    found: { type: 'boolean', description: 'false if no recipe is present' },
    title: { type: 'string' },
    description: { type: ['string', 'null'], description: 'One or two sentences, or null' },
    servings: { type: ['integer', 'null'] },
    prep_minutes: { type: ['integer', 'null'] },
    cook_minutes: { type: ['integer', 'null'] },
    ingredients: {
      type: 'array',
      items: { type: 'string' },
      description: 'One ingredient per item, formatted "<quantity> <unit> <name>, <note>"',
    },
    steps: { type: 'array', items: { type: 'string' } },
    language: { type: 'string', enum: ['pl', 'en'] },
    cuisine: CUISINE_FIELD,
  },
}

export const EXTRACT_INSTRUCTIONS = `Extract the recipe exactly as written, in its original language (Polish or English). Do not translate.
- ingredients: one item per ingredient. Start with the quantity as a number (use decimals or simple fractions like 1/2, never words), then the unit, then the ingredient name, then optionally ", note". Example: "200 g mąki pszennej, przesianej" or "1/2 tsp salt". If there is no quantity, write just the name ("sól do smaku").
- steps: one item per step, without numbering, kept close to the original wording.
- servings / times: integers if stated or clearly implied, otherwise null.
- cuisine: pick the closest from the list, or null if unclear.
- If there is no recipe, set found to false and leave the other fields empty.`

export const TRANSLATE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'description', 'ingredients', 'steps', 'cuisine'],
  properties: {
    title: { type: 'string' },
    description: { type: ['string', 'null'] },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['unit', 'name', 'note'],
        properties: {
          unit: { type: ['string', 'null'] },
          name: { type: 'string' },
          note: { type: ['string', 'null'] },
        },
      },
    },
    steps: { type: 'array', items: { type: 'string' } },
    cuisine: CUISINE_FIELD,
  },
}

/** Parse the model's text as JSON, tolerating one surrounding ``` fence. */
export function parseModelJson(text: string): unknown {
  const fenced = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  try {
    return JSON.parse(fenced ? fenced[1] : text.trim())
  } catch {
    throw new RecipeReadError(READ_ERROR)
  }
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function positiveInt(x: unknown): number | null {
  return typeof x === 'number' && Number.isInteger(x) && x > 0 ? x : null
}

function textOrNull(x: unknown): string | null {
  return typeof x === 'string' && x.trim() ? x.trim() : null
}

function stringList(x: unknown): string[] {
  return Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean) : []
}

export function validateExtracted(x: unknown): ExtractedRecipe {
  if (!isObject(x)) throw new RecipeReadError(READ_ERROR)
  if (x.found === false) throw new RecipeReadError('No recipe found there.')
  const title = textOrNull(x.title)
  const ingredients = stringList(x.ingredients)
  const steps = stringList(x.steps)
  if (!title || !ingredients.length || !steps.length) throw new RecipeReadError(READ_ERROR)
  const language: Lang =
    x.language === 'pl' || x.language === 'en'
      ? x.language
      : /[ąćęłńóśźż]/i.test([title, ...ingredients, ...steps].join(' '))
        ? 'pl'
        : 'en'
  return {
    title,
    description: textOrNull(x.description),
    servings: positiveInt(x.servings),
    prep_minutes: positiveInt(x.prep_minutes),
    cook_minutes: positiveInt(x.cook_minutes),
    ingredients,
    steps,
    language,
    cuisine: isCuisine(x.cuisine) ? x.cuisine : null,
  }
}

export function validateTranslation(x: unknown, original: TranslatableRecipe): TranslationResult {
  if (!isObject(x)) throw new RecipeReadError(TRANSLATE_ERROR)
  const title = textOrNull(x.title)
  const items = Array.isArray(x.ingredients) ? x.ingredients : []
  const steps = stringList(x.steps)
  if (!title || items.length !== original.ingredients.length || steps.length !== original.steps.length) {
    throw new RecipeReadError(TRANSLATE_ERROR)
  }
  const ingredients = items.map((item, i): Ingredient => {
    if (!isObject(item) || !textOrNull(item.name)) throw new RecipeReadError(TRANSLATE_ERROR)
    return {
      qty: original.ingredients[i].qty,
      unit: textOrNull(item.unit),
      name: textOrNull(item.name)!,
      note: textOrNull(item.note),
    }
  })
  return {
    translation: { title, description: textOrNull(x.description), ingredients, steps },
    cuisine: isCuisine(x.cuisine) ? x.cuisine : null,
  }
}
