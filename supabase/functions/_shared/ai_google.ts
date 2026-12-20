// Google AI (Gemini API, generateContent over plain fetch). Serves Gemini and Gemma models.
import { AiError, type AiInput, type AiProvider } from './ai.ts'
import {
  EXTRACT_INSTRUCTIONS,
  EXTRACT_SCHEMA,
  parseModelJson,
  RecipeReadError,
  TRANSLATE_SCHEMA,
  validateExtracted,
  validateTranslation,
  type Lang,
  type TranslatableRecipe,
} from './recipe.ts'

export type GooglePart = { text: string } | { inlineData: { mimeType: string; data: string } }

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

/** Gemini models get schema-constrained output; Gemma models get the schema in the prompt. */
export function buildGoogleRequest(model: string, parts: GooglePart[], schema: object): object {
  const constrained = model.startsWith('gemini-')
  const allParts: GooglePart[] = constrained
    ? parts
    : [...parts, { text: `Return only JSON, no other text, matching this JSON Schema:\n${JSON.stringify(schema)}` }]
  return {
    contents: [{ role: 'user', parts: allParts }],
    generationConfig: constrained
      ? { responseMimeType: 'application/json', responseJsonSchema: schema }
      : { responseMimeType: 'application/json' },
  }
}

type GoogleBody = {
  error?: { message?: string }
  promptFeedback?: { blockReason?: string }
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
}

export function readGoogleResponse(status: number, json: unknown): string {
  const body = (json ?? {}) as GoogleBody
  if (status === 429) throw new AiError('limit')
  if (status === 401 || status === 403) throw new AiError('auth')
  if (status === 400 && /api key/i.test(body.error?.message ?? '')) throw new AiError('auth')
  if (status < 200 || status >= 300) throw new AiError('service')
  if (body.promptFeedback?.blockReason) throw new AiError('blocked')
  const candidate = body.candidates?.[0]
  const finish = candidate?.finishReason ?? 'STOP'
  if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'IMAGE_SAFETY', 'RECITATION'].includes(finish)) {
    throw new AiError('blocked')
  }
  if (finish === 'MAX_TOKENS') throw new RecipeReadError('The recipe was too long to read.')
  const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  if (!text.trim()) throw new AiError('service')
  return text
}

const LANG_NAME: Record<Lang, string> = { pl: 'Polish', en: 'English' }

export function googleProvider(apiKey: string, model: string, fetchFn: typeof fetch = fetch): AiProvider {
  async function ask(parts: GooglePart[], schema: object): Promise<unknown> {
    let res: Response
    try {
      res = await fetchFn(`${BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(buildGoogleRequest(model, parts, schema)),
      })
    } catch {
      throw new AiError('service')
    }
    const json = await res.json().catch(() => null)
    if (!res.ok) console.error('Google AI error', res.status, JSON.stringify(json))
    return parseModelJson(readGoogleResponse(res.status, json))
  }

  return {
    async extractRecipe(input: AiInput) {
      const parts: GooglePart[] =
        input.kind === 'page'
          ? [{ text: `Recipe web page (${input.url}):\n\n${input.text}` }]
          : [
              ...input.images.map((img) => ({ inlineData: { mimeType: img.mediaType, data: img.data } })),
              { text: `These ${input.images.length} photo(s) show one recipe (e.g. a cookbook page or handwritten card).` },
            ]
      parts.push({ text: EXTRACT_INSTRUCTIONS })
      return validateExtracted(await ask(parts, EXTRACT_SCHEMA))
    },

    async translateRecipe(recipe: TranslatableRecipe, target: Lang) {
      const source = {
        title: recipe.title,
        description: recipe.description,
        ingredients: recipe.ingredients.map((i) => ({ unit: i.unit, name: i.name, note: i.note ?? null })),
        steps: recipe.steps,
      }
      const prompt = `Translate this recipe from ${LANG_NAME[recipe.language]} to ${LANG_NAME[target]}. Keep every ingredient and step in the same order and count. Translate unit words to the usual ones in the target language; never change numbers. Also pick the cuisine from the list, or null.

${JSON.stringify(source)}`
      return validateTranslation(await ask([{ text: prompt }], TRANSLATE_SCHEMA), recipe)
    },
  }
}
