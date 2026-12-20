// Import a recipe from a web link or from photos of a recipe.
// POST { url: string, householdId: string }  or  { images: [{ data: base64, mediaType }], householdId }
// Returns a draft recipe for the user to review before saving.
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.1'

const MODEL = 'claude-opus-5-5'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface Draft {
  title: string
  description: string | null
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  ingredients: string[]
  steps: string[]
  language: 'pl' | 'en'
  source_url: string | null
  image_path: string | null
  source: 'structured-data' | 'ai'
}

const RECIPE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['found', 'title', 'description', 'servings', 'prep_minutes', 'cook_minutes', 'ingredients', 'steps', 'language'],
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
  },
}

const INSTRUCTIONS = `Extract the recipe exactly as written, in its original language (Polish or English). Do not translate.
- ingredients: one item per ingredient. Start with the quantity as a number (use decimals or simple fractions like 1/2, never words), then the unit, then the ingredient name, then optionally ", note". Example: "200 g mąki pszennej, przesianej" or "1/2 tsp salt". If there is no quantity, write just the name ("sól do smaku").
- steps: one item per step, without numbering, kept close to the original wording.
- servings / times: integers if stated or clearly implied, otherwise null.
- If there is no recipe, set found to false and leave the other fields empty.`

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

// ---------- link import: schema.org JSON-LD first ----------

function isoMinutes(v: unknown): number | null {
  if (typeof v !== 'string') return null
  const m = v.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/)
  if (!m) return null
  const total = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  return total > 0 ? total : null
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

function clean(s: unknown): string {
  return decodeEntities(String(s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function findRecipeNode(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findRecipeNode(n)
      if (hit) return hit
    }
    return null
  }
  const obj = node as Record<string, unknown>
  const t = obj['@type']
  if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) return obj
  return findRecipeNode(obj['@graph']) ?? findRecipeNode(obj['mainEntity'])
}

function flattenSteps(v: unknown): string[] {
  if (!v) return []
  if (typeof v === 'string') return v.split(/\n+/).map(clean).filter(Boolean)
  if (Array.isArray(v)) return v.flatMap(flattenSteps)
  const o = v as Record<string, unknown>
  if (o['@type'] === 'HowToSection') return flattenSteps(o.itemListElement)
  return o.text ? [clean(o.text)] : o.name ? [clean(o.name)] : []
}

function firstImage(v: unknown): string | null {
  if (!v) return null
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return firstImage(v[0])
  const o = v as Record<string, unknown>
  return typeof o.url === 'string' ? o.url : null
}

function guessLanguage(text: string, htmlLang: string | null): 'pl' | 'en' {
  if (htmlLang?.toLowerCase().startsWith('pl')) return 'pl'
  if (htmlLang?.toLowerCase().startsWith('en')) return 'en'
  return /[ąćęłńóśźż]/i.test(text) ? 'pl' : 'en'
}

function fromJsonLd(html: string) {
  const blocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
  for (const b of blocks) {
    try {
      const recipe = findRecipeNode(JSON.parse(b[1].trim()))
      if (!recipe) continue
      const ingredients = ((recipe.recipeIngredient ?? recipe.ingredients ?? []) as unknown[]).map(clean).filter(Boolean)
      const steps = flattenSteps(recipe.recipeInstructions)
      if (!ingredients.length || !steps.length) continue
      const yieldRaw = Array.isArray(recipe.recipeYield) ? recipe.recipeYield[0] : recipe.recipeYield
      const servings = parseInt(String(yieldRaw ?? ''), 10)
      return {
        title: clean(recipe.name),
        description: clean(recipe.description) || null,
        servings: Number.isFinite(servings) && servings > 0 ? servings : null,
        prep_minutes: isoMinutes(recipe.prepTime),
        cook_minutes: isoMinutes(recipe.cookTime) ?? isoMinutes(recipe.totalTime),
        ingredients,
        steps,
        image: firstImage(recipe.image),
      }
    } catch {
      // malformed JSON-LD: try the next block
    }
  }
  return null
}

function pageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|li|h\d|div|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, 60000)
}

// ---------- Claude ----------

async function askClaude(content: Anthropic.Beta.Messages.BetaContentBlockParam[]) {
  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: RECIPE_SCHEMA } },
    messages: [{ role: 'user', content: [...content, { type: 'text', text: INSTRUCTIONS }] }],
  })
  if (res.stop_reason === 'refusal') throw new Error('The AI declined to read this content.')
  if (res.stop_reason === 'max_tokens') throw new Error('The recipe was too long to read.')
  const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  const out = JSON.parse(text)
  if (!out.found) throw new Error('No recipe found there.')
  return out as Omit<Draft, 'source_url' | 'image_path' | 'source'> & { found: boolean }
}

// ---------- photo of the dish from the page ----------

async function saveImage(
  supabase: SupabaseClient,
  householdId: string,
  imageUrl: string,
  pageUrl: string,
): Promise<string | null> {
  try {
    const res = await fetch(new URL(imageUrl, pageUrl), { headers: { 'User-Agent': UA } })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !type.startsWith('image/')) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.byteLength > 8_000_000) return null
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    const path = `${householdId}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('recipe-images').upload(path, bytes, { contentType: type })
    return error ? null : path
  } catch {
    return null
  }
}

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

// ---------- handler ----------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return json({ error: 'Please sign in again.' }, 401)

  try {
    const body = await req.json()
    const householdId = String(body.householdId ?? '')
    const { data: member } = await supabase.rpc('is_member', { hid: householdId })
    if (!member) return json({ error: 'Not a member of this kitchen.' }, 403)

    if (typeof body.url === 'string') {
      const url = new URL(body.url)
      if (!['http:', 'https:'].includes(url.protocol)) return json({ error: 'Not a web link.' }, 400)
      const page = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pl,en;q=0.8' }, redirect: 'follow' })
      if (!page.ok) return json({ error: `The site answered ${page.status}. Try a photo or screenshot instead.` }, 422)
      const html = await page.text()
      const htmlLang = html.match(/<html[^>]*\blang=["']?([a-zA-Z-]+)/i)?.[1] ?? null
      const ogImage = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)?.[1] ?? null

      const ld = fromJsonLd(html)
      let draft: Draft
      let imageUrl: string | null
      if (ld) {
        draft = {
          ...ld,
          language: guessLanguage([ld.title, ...ld.ingredients].join(' '), htmlLang),
          source_url: url.toString(),
          image_path: null,
          source: 'structured-data',
        }
        imageUrl = ld.image ?? ogImage
      } else {
        const ai = await askClaude([{ type: 'text', text: `Recipe web page (${url}):\n\n${pageText(html)}` }])
        draft = { ...ai, source_url: url.toString(), image_path: null, source: 'ai' }
        imageUrl = ogImage
      }
      if (imageUrl) draft.image_path = await saveImage(supabase, householdId, imageUrl, url.toString())
      return json({ draft })
    }

    if (Array.isArray(body.images) && body.images.length) {
      const images = body.images.slice(0, 4) as { data: string; mediaType: string }[]
      const content: Anthropic.Beta.Messages.BetaContentBlockParam[] = images.map((img) => ({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mediaType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
          data: img.data,
        },
      }))
      content.push({ type: 'text', text: `These ${images.length} photo(s) show one recipe (e.g. a cookbook page or handwritten card).` })
      const ai = await askClaude(content)
      const draft: Draft = { ...ai, source_url: null, image_path: null, source: 'ai' }
      return json({ draft })
    }

    return json({ error: 'Send a url or images.' }, 400)
  } catch (e) {
    console.error(e)
    const msg = e instanceof Anthropic.APIError ? 'The AI service had a problem. Try again in a moment.' : (e as Error).message
    return json({ error: msg }, 500)
  }
})
