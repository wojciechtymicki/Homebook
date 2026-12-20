import { assertEquals } from 'jsr:@std/assert@1'
import { CUISINES, cuisineFromText, isCuisine } from './cuisines.ts'

Deno.test('the cuisine list has the 13 agreed keys in order', () => {
  assertEquals(
    CUISINES.map((c) => c.key),
    ['polish', 'italian', 'french', 'mediterranean', 'spanish', 'middle_eastern', 'indian', 'chinese', 'japanese', 'thai_vietnamese', 'mexican', 'american', 'other'],
  )
})

Deno.test('isCuisine accepts only known keys', () => {
  assertEquals(isCuisine('italian'), true)
  assertEquals(isCuisine('klingon'), false)
  assertEquals(isCuisine(null), false)
})

Deno.test('cuisineFromText maps Polish and English page tags', () => {
  assertEquals(cuisineFromText('kuchnia włoska'), 'italian')
  assertEquals(cuisineFromText('Polish'), 'polish')
  assertEquals(cuisineFromText('Kuchnia polska'), 'polish')
  assertEquals(cuisineFromText(['Thai']), 'thai_vietnamese')
  assertEquals(cuisineFromText('Greek'), 'mediterranean')
  assertEquals(cuisineFromText('Mexican, Tex-Mex'), 'mexican')
})

Deno.test('cuisineFromText returns null when unsure', () => {
  assertEquals(cuisineFromText('Fusion'), null)
  assertEquals(cuisineFromText('Asian'), null)
  assertEquals(cuisineFromText(''), null)
  assertEquals(cuisineFromText(null), null)
  assertEquals(cuisineFromText(undefined), null)
})
