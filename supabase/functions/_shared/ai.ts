// The one place that decides which AI reads recipes. Switching models or providers
// means changing the AI_PROVIDER / AI_MODEL secrets, not the code that uses this.
import { anthropicProvider } from './ai_anthropic.ts'
import { googleProvider } from './ai_google.ts'
import type { ExtractedRecipe, Lang, TranslatableRecipe, TranslationResult } from './recipe.ts'

export type AiInput =
  | { kind: 'page'; url: string; text: string }
  | { kind: 'photos'; images: { data: string; mediaType: string }[] }

export interface AiProvider {
  extractRecipe(input: AiInput): Promise<ExtractedRecipe>
  translateRecipe(recipe: TranslatableRecipe, target: Lang): Promise<TranslationResult>
}

export type AiErrorKind = 'limit' | 'busy' | 'slow' | 'auth' | 'blocked' | 'service'

const MESSAGES: Record<AiErrorKind, string> = {
  limit: "Today's free AI limit is used up. Try again tomorrow.",
  busy: 'Too many AI requests right now. Wait a minute and try again.',
  slow: 'The AI took too long. Try again.',
  auth: "The AI key isn't working. Check GOOGLE_AI_API_KEY in Supabase.",
  blocked: 'The AI declined to read this.',
  service: 'The AI service had a problem. Try again in a moment.',
}

export class AiError extends Error {
  constructor(public kind: AiErrorKind, message = MESSAGES[kind]) {
    super(message)
  }
}

export function getProvider(env: (name: string) => string | undefined): AiProvider {
  const provider = env('AI_PROVIDER') || 'google'
  if (provider === 'google') {
    const key = env('GOOGLE_AI_API_KEY')
    if (!key) throw new AiError('auth')
    return googleProvider(key, env('AI_MODEL') || 'gemini-3.6-flash')
  }
  if (provider === 'anthropic') {
    const key = env('ANTHROPIC_API_KEY')
    if (!key) throw new AiError('auth', "The AI key isn't working. Check ANTHROPIC_API_KEY in Supabase.")
    return anthropicProvider(key, env('AI_MODEL') || 'claude-opus-5-5')
  }
  throw new AiError('service', `Unknown AI_PROVIDER "${provider}". Use google or anthropic.`)
}
