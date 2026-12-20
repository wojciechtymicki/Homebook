import { assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1'
import { AiError } from './ai.ts'
import { buildGoogleRequest, googleProvider, readGoogleResponse } from './ai_google.ts'
import { EXTRACT_SCHEMA, RecipeReadError } from './recipe.ts'

type Req = { generationConfig: Record<string, unknown>; contents: { parts: { text?: string }[] }[] }

Deno.test('gemini requests constrain the output to the schema', () => {
  const req = buildGoogleRequest('gemini-3.6-flash', [{ text: 'x' }], EXTRACT_SCHEMA) as Req
  assertEquals(req.generationConfig.responseMimeType, 'application/json')
  assertEquals(req.generationConfig.responseJsonSchema, EXTRACT_SCHEMA)
})

Deno.test('gemma requests carry the schema in the prompt instead', () => {
  const req = buildGoogleRequest('gemma-4-31b-it', [{ text: 'x' }], EXTRACT_SCHEMA) as Req
  assertEquals(req.generationConfig.responseMimeType, 'application/json')
  assertEquals('responseJsonSchema' in req.generationConfig, false)
  const parts = req.contents[0].parts
  assertEquals(parts[parts.length - 1].text?.includes('JSON Schema'), true)
})

const ok = (parts: string[], finishReason = 'STOP') => ({
  candidates: [{ content: { parts: parts.map((text) => ({ text })) }, finishReason }],
})

Deno.test('readGoogleResponse joins the text parts', () => {
  assertEquals(readGoogleResponse(200, ok(['{"a"', ':1}'])), '{"a":1}')
})

Deno.test('readGoogleResponse maps HTTP errors to AiError kinds', () => {
  const kind = (status: number) => {
    try {
      readGoogleResponse(status, { error: { message: 'x' } })
    } catch (e) {
      return (e as AiError).kind
    }
  }
  assertEquals(kind(429), 'busy')
  assertEquals(kind(401), 'auth')
  assertEquals(kind(403), 'auth')
  assertEquals(kind(500), 'service')
})

Deno.test('readGoogleResponse treats a 400 about the API key as a key problem', () => {
  const e = assertThrows(() => readGoogleResponse(400, { error: { message: 'API key not valid. Please pass a valid API key.' } }), AiError)
  assertEquals(e.kind, 'auth')
  const other = assertThrows(() => readGoogleResponse(400, { error: { message: 'Invalid JSON payload' } }), AiError)
  assertEquals(other.kind, 'service')
})

Deno.test('readGoogleResponse reports safety blocks', () => {
  assertThrows(() => readGoogleResponse(200, { promptFeedback: { blockReason: 'SAFETY' } }), AiError, 'The AI declined to read this.')
  assertThrows(() => readGoogleResponse(200, ok([''], 'SAFETY')), AiError, 'The AI declined to read this.')
})

Deno.test('readGoogleResponse treats a cut-off answer as unreadable', () => {
  assertThrows(() => readGoogleResponse(200, ok(['{"a"'], 'MAX_TOKENS')), RecipeReadError)
})

const recipeJson = JSON.stringify({
  found: true,
  title: 'Placki',
  description: null,
  servings: 2,
  prep_minutes: null,
  cook_minutes: null,
  ingredients: ['2 jajka'],
  steps: ['Smaż.'],
  language: 'pl',
  cuisine: 'polish',
})

Deno.test('googleProvider sends photos to generateContent with the key header', async () => {
  let seenUrl = ''
  let seenKey = ''
  let seenBody: Req | null = null
  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(url)
    seenKey = new Headers(init?.headers).get('x-goog-api-key') ?? ''
    seenBody = JSON.parse(String(init?.body))
    return new Response(JSON.stringify(ok([recipeJson])), { status: 200 })
  }) as typeof fetch
  const r = await googleProvider('k', 'gemini-3.6-flash', fakeFetch).extractRecipe({
    kind: 'photos',
    images: [{ data: 'AAA', mediaType: 'image/jpeg' }],
  })
  assertEquals(seenUrl, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent')
  assertEquals(seenKey, 'k')
  assertEquals((seenBody as unknown as { contents: { parts: unknown[] }[] }).contents[0].parts[0], {
    inlineData: { mimeType: 'image/jpeg', data: 'AAA' },
  })
  assertEquals(r.title, 'Placki')
  assertEquals(r.cuisine, 'polish')
})

const quota429 = (quotaId: string) => ({
  error: {
    code: 429,
    message: 'Quota exceeded',
    details: [
      { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
      { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '38s' },
    ],
  },
})

Deno.test('googleProvider turns a daily-quota 429 into the free-limit message', async () => {
  const body = JSON.stringify(quota429('GenerateRequestsPerDayPerProjectPerModel-FreeTier'))
  const fakeFetch = (async () => new Response(body, { status: 429 })) as typeof fetch
  await assertRejects(
    () => googleProvider('k', 'gemini-3.6-flash', fakeFetch).extractRecipe({ kind: 'page', url: 'https://x', text: 'x' }),
    AiError,
    "Today's free AI limit is used up. Try again tomorrow.",
  )
})

Deno.test('a per-minute 429 says to wait a minute, not until tomorrow', () => {
  const e = assertThrows(() => readGoogleResponse(429, quota429('GenerateRequestsPerMinutePerProjectPerModel-FreeTier')), AiError)
  assertEquals(e.kind, 'busy')
  assertEquals(e.message, 'Too many AI requests right now. Wait a minute and try again.')
})

Deno.test('gemini requests ask for low thinking; gemma requests send no thinking setting', () => {
  const gemini = buildGoogleRequest('gemini-3.6-flash', [{ text: 'x' }], EXTRACT_SCHEMA) as Req
  assertEquals(gemini.generationConfig.thinkingConfig, { thinkingLevel: 'low' })
  const gemma = buildGoogleRequest('gemma-4-31b-it', [{ text: 'x' }], EXTRACT_SCHEMA) as Req
  assertEquals('thinkingConfig' in gemma.generationConfig, false)
})

Deno.test('googleProvider gives up with a clear message when the AI takes too long', async () => {
  const hang = ((_url: string, init?: RequestInit) =>
    new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))) as typeof fetch
  await assertRejects(
    () => googleProvider('k', 'gemini-3.6-flash', hang, 20).extractRecipe({ kind: 'page', url: 'https://x', text: 'x' }),
    AiError,
    'The AI took too long. Try again.',
  )
})

Deno.test('googleProvider translates and keeps amounts', async () => {
  const translated = JSON.stringify({
    title: 'Pancakes',
    description: null,
    ingredients: [{ unit: null, name: 'eggs', note: null }],
    steps: ['Fry.'],
    cuisine: null,
  })
  const fakeFetch = (async () => new Response(JSON.stringify(ok([translated])), { status: 200 })) as typeof fetch
  const res = await googleProvider('k', 'gemini-3.6-flash', fakeFetch).translateRecipe(
    { title: 'Placki', description: null, language: 'pl', ingredients: [{ qty: 2, unit: null, name: 'jajka' }], steps: ['Smaż.'] },
    'en',
  )
  assertEquals(res.translation.ingredients[0], { qty: 2, unit: null, name: 'eggs', note: null })
})

const draftJson = JSON.stringify({
  found: true, title: 'Placki', description: null, servings: 2, prep_minutes: null, cook_minutes: null,
  ingredients: ['1 jajko'], steps: ['Smażyć.'], language: 'pl', cuisine: 'polish',
})

Deno.test('googleProvider retries once when Google is overloaded', async () => {
  let calls = 0
  const flaky = (async () => {
    calls += 1
    return calls === 1
      ? new Response('{"error":{"code":503,"message":"The model is overloaded."}}', { status: 503 })
      : new Response(JSON.stringify(ok([draftJson])), { status: 200 })
  }) as typeof fetch
  const r = await googleProvider('k', 'gemini-3.6-flash', flaky, 1000, 1).extractRecipe({ kind: 'page', url: 'https://x', text: 'x' })
  assertEquals(r.title, 'Placki')
  assertEquals(calls, 2)
})

Deno.test('a repeated Google failure names its code', async () => {
  const down = (async () => new Response('{"error":{"code":503}}', { status: 503 })) as typeof fetch
  await assertRejects(
    () => googleProvider('k', 'gemini-3.6-flash', down, 1000, 1).extractRecipe({ kind: 'page', url: 'https://x', text: 'x' }),
    AiError,
    'The AI service had a problem (Google 503). Try again in a moment.',
  )
})
