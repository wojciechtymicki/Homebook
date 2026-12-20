// Claude (Anthropic API). Kept ready for later: set AI_PROVIDER=anthropic and ANTHROPIC_API_KEY.
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0'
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

type Block = Anthropic.Beta.Messages.BetaContentBlockParam

const LANG_NAME: Record<Lang, string> = { pl: 'Polish', en: 'English' }

export function anthropicProvider(apiKey: string, model: string): AiProvider {
  const client = new Anthropic({ apiKey })

  async function ask(content: Block[], schema: Record<string, unknown>): Promise<unknown> {
    let res: Anthropic.Beta.Messages.BetaMessage
    try {
      res = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema } },
        messages: [{ role: 'user', content }],
      })
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) throw new AiError('limit', 'The AI is busy. Try again in a moment.')
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
        throw new AiError('auth', "The AI key isn't working. Check ANTHROPIC_API_KEY in Supabase.")
      }
      throw new AiError('service')
    }
    if (res.stop_reason === 'refusal') throw new AiError('blocked')
    if (res.stop_reason === 'max_tokens') throw new RecipeReadError('The recipe was too long to read.')
    return parseModelJson(res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''))
  }

  return {
    async extractRecipe(input: AiInput) {
      const content: Block[] =
        input.kind === 'page'
          ? [{ type: 'text', text: `Recipe web page (${input.url}):\n\n${input.text}` }]
          : [
              ...input.images.map(
                (img): Block => ({
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: img.mediaType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
                    data: img.data,
                  },
                }),
              ),
              { type: 'text', text: `These ${input.images.length} photo(s) show one recipe (e.g. a cookbook page or handwritten card).` },
            ]
      content.push({ type: 'text', text: EXTRACT_INSTRUCTIONS })
      return validateExtracted(await ask(content, EXTRACT_SCHEMA))
    },

    async translateRecipe(recipe: TranslatableRecipe, target: Lang) {
      const source = {
        title: recipe.title,
        description: recipe.description,
        ingredients: recipe.ingredients.map((i) => ({ unit: i.unit, name: i.name, note: i.note ?? null })),
        steps: recipe.steps,
      }
      const text = `Translate this recipe from ${LANG_NAME[recipe.language]} to ${LANG_NAME[target]}. Keep every ingredient and step in the same order and count. Translate unit words to the usual ones in the target language; never change numbers. Also pick the cuisine from the list, or null.

${JSON.stringify(source)}`
      return validateTranslation(await ask([{ type: 'text', text }], TRANSLATE_SCHEMA), recipe)
    },
  }
}
