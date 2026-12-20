import { assertEquals, assertThrows } from 'jsr:@std/assert@1'
import { parseModelJson, RecipeReadError, validateExtracted, validateTranslation, type TranslatableRecipe } from './recipe.ts'

const good = {
  found: true,
  title: 'Pierogi ruskie',
  description: null,
  servings: 4,
  prep_minutes: 40,
  cook_minutes: 10,
  ingredients: ['500 g mąki', '1 jajko'],
  steps: ['Zagnieć ciasto.', 'Ugotuj.'],
  language: 'pl',
  cuisine: 'polish',
}

Deno.test('parseModelJson strips a ```json fence', () => {
  assertEquals(parseModelJson('```json\n{"a":1}\n```'), { a: 1 })
  assertEquals(parseModelJson('  {"a":2}  '), { a: 2 })
})

Deno.test('parseModelJson rejects text that is not JSON', () => {
  assertThrows(() => parseModelJson('nope'), RecipeReadError)
})

Deno.test('validateExtracted passes a good recipe through', () => {
  const r = validateExtracted(good)
  assertEquals(r.title, 'Pierogi ruskie')
  assertEquals(r.cuisine, 'polish')
  assertEquals(r.servings, 4)
})

Deno.test('validateExtracted reports found:false as no recipe', () => {
  assertThrows(() => validateExtracted({ ...good, found: false }), RecipeReadError, 'No recipe found there.')
})

Deno.test('validateExtracted turns bad numbers into null', () => {
  const r = validateExtracted({ ...good, servings: 2.5, prep_minutes: -3, cook_minutes: 'ten' })
  assertEquals([r.servings, r.prep_minutes, r.cook_minutes], [null, null, null])
})

Deno.test('validateExtracted rejects empty ingredients, steps or title', () => {
  assertThrows(() => validateExtracted({ ...good, ingredients: [] }), RecipeReadError)
  assertThrows(() => validateExtracted({ ...good, steps: [] }), RecipeReadError)
  assertThrows(() => validateExtracted({ ...good, title: '  ' }), RecipeReadError)
  assertThrows(() => validateExtracted('a string'), RecipeReadError)
})

Deno.test('validateExtracted drops unknown cuisines and guesses a bad language', () => {
  const r = validateExtracted({ ...good, cuisine: 'klingon', language: 'xx' })
  assertEquals(r.cuisine, null)
  assertEquals(r.language, 'pl')
  const en = validateExtracted({ ...good, title: 'Pancakes', ingredients: ['1 egg'], steps: ['Mix.'], language: 'xx' })
  assertEquals(en.language, 'en')
})

const original: TranslatableRecipe = {
  title: 'Naleśniki',
  description: null,
  language: 'pl',
  ingredients: [
    { qty: 200, unit: 'g', name: 'mąki', note: null },
    { qty: 2, unit: null, name: 'jajka', note: null },
    { qty: null, unit: null, name: 'sól', note: 'do smaku' },
  ],
  steps: ['Wymieszaj.', 'Smaż.'],
}

const translated = {
  title: 'Pancakes',
  description: null,
  ingredients: [
    { unit: 'g', name: 'flour', note: null },
    { unit: null, name: 'eggs', note: null },
    { unit: null, name: 'salt', note: 'to taste' },
  ],
  steps: ['Mix.', 'Fry.'],
  cuisine: 'polish',
}

Deno.test('validateTranslation rejects a different number of ingredients', () => {
  assertThrows(
    () => validateTranslation({ ...translated, ingredients: translated.ingredients.slice(0, 2) }, original),
    RecipeReadError,
    "Couldn't translate this recipe. Try again.",
  )
})

Deno.test('validateTranslation rejects a different number of steps', () => {
  assertThrows(() => validateTranslation({ ...translated, steps: ['Mix and fry.'] }, original), RecipeReadError)
})

Deno.test('validateTranslation keeps amounts from the original and words from the model', () => {
  const { translation, cuisine } = validateTranslation({ ...translated, ingredients: [{ ...translated.ingredients[0], qty: 999 }, ...translated.ingredients.slice(1)] }, original)
  assertEquals(translation.ingredients[0], { qty: 200, unit: 'g', name: 'flour', note: null })
  assertEquals(translation.ingredients[2].note, 'to taste')
  assertEquals(translation.title, 'Pancakes')
  assertEquals(cuisine, 'polish')
})
