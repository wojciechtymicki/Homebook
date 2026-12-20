import { assertEquals, assertThrows } from 'jsr:@std/assert@1'
import { AiError, getProvider } from './ai.ts'

Deno.test('getProvider without a key reports the key problem', () => {
  const e = assertThrows(() => getProvider(() => undefined), AiError)
  assertEquals(e.kind, 'auth')
})

Deno.test('getProvider defaults to Google when it has a key', () => {
  const env: Record<string, string> = { GOOGLE_AI_API_KEY: 'k' }
  const p = getProvider((n) => env[n])
  assertEquals(typeof p.extractRecipe, 'function')
  assertEquals(typeof p.translateRecipe, 'function')
})

Deno.test('getProvider with AI_PROVIDER=anthropic needs the Anthropic key', () => {
  const env: Record<string, string> = { AI_PROVIDER: 'anthropic', GOOGLE_AI_API_KEY: 'k' }
  const e = assertThrows(() => getProvider((n) => env[n]), AiError)
  assertEquals(e.kind, 'auth')
})

Deno.test('getProvider rejects an unknown provider name', () => {
  const env: Record<string, string> = { AI_PROVIDER: 'nope', GOOGLE_AI_API_KEY: 'k' }
  assertThrows(() => getProvider((n) => env[n]), AiError)
})
