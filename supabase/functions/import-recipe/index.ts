// Import a recipe from a web link or from photos of a recipe, and translate saved recipes.
// POST { url, householdId }  or  { images: [{ data: base64, mediaType }], householdId }  -> { draft }
// POST { action: 'translate', recipeId }  -> { language }
// Which AI reads recipes is decided by the AI_PROVIDER / AI_MODEL secrets (see ../_shared/ai.ts).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.1'
import { AiError, getProvider } from '../_shared/ai.ts'
import { cuisineFromText, type Cuisine } from '../_shared/cuisines.ts'
import { fromRecipeFields } from '../_shared/pagefields.ts'
import { RecipeReadError, type Ingredient, type Lang } from '../_shared/recipe.ts'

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
  cuisine: Cuisine | null
}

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
        cuisine: cuisineFromText(recipe.recipeCuisine as string | string[] | undefined),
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

// ---------- translate a saved recipe ----------

const OTHER: Record<Lang, Lang> = { pl: 'en', en: 'pl' }

async function translate(supabase: SupabaseClient, recipeId: string): Promise<Response> {
  // read through the user's own client, so row-level security decides access
  const { data: recipe } = await supabase
    .from('recipes')
    .select('id, title, description, ingredients, steps, language, cuisine, updated_at')
    .eq('id', recipeId)
    .maybeSingle()
  if (!recipe) return json({ error: 'Recipe not found.' }, 404)
  const source = recipe.language as Lang
  const target = OTHER[source]
  const { translation, cuisine } = await getProvider((n) => Deno.env.get(n)).translateRecipe(
    {
      title: recipe.title,
      description: recipe.description,
      ingredients: recipe.ingredients as Ingredient[],
      steps: recipe.steps as string[],
      language: source,
    },
    target,
  )
  const patch: Record<string, unknown> = { translations: { [target]: translation } }
  if (!recipe.cuisine && cuisine) patch.cuisine = cuisine
  // only if nobody edited the recipe meanwhile; otherwise this translation is already stale
  const { data: saved, error } = await supabase
    .from('recipes')
    .update(patch)
    .eq('id', recipeId)
    .eq('updated_at', recipe.updated_at)
    .select('id')
  if (error) throw new Error(error.message)
  // never report success for a translation that wasn't stored
  if (!saved?.length) return json({ error: 'The recipe changed while it was being translated. Try again.' }, 409)
  return json({ language: target })
}

// ---------- handler ----------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  if (!publicKey) {
    console.error('Neither SUPABASE_ANON_KEY nor SUPABASE_PUBLISHABLE_KEY is set')
    return json({ error: 'The server is missing its Supabase key.' }, 500)
  }
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, publicKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return json({ error: 'Please sign in again.' }, 401)

  try {
    const body = await req.json()
    if (body.action === 'translate') return await translate(supabase, String(body.recipeId ?? ''))

    const householdId = String(body.householdId ?? '')
    const { data: member } = await supabase.rpc('is_member', { hid: householdId })
    if (!member) return json({ error: 'Not a member of this kitchen.' }, 403)
    const ai = () => getProvider((n) => Deno.env.get(n))

    if (typeof body.url === 'string') {
      const url = new URL(body.url)
      if (!['http:', 'https:'].includes(url.protocol)) return json({ error: 'Not a web link.' }, 400)
      const page = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pl,en;q=0.8' }, redirect: 'follow' })
      if (!page.ok) return json({ error: `The site answered ${page.status}. Try a photo or screenshot instead.` }, 422)
      const html = await page.text()
      const htmlLang = html.match(/<html[^>]*\blang=["']?([a-zA-Z-]+)/i)?.[1] ?? null
      const ogImage = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)?.[1] ?? null

      // no-AI readers first: schema.org data, then Drupal recipe fields (kwestiasmaku.com)
      const ld = fromJsonLd(html) ?? fromRecipeFields(html)
      let draft: Draft
      let imageUrl: string | null
      if (ld) {
        const { image, ...rest } = ld
        draft = {
          ...rest,
          language: guessLanguage([ld.title, ...ld.ingredients].join(' '), htmlLang),
          source_url: url.toString(),
          image_path: null,
          source: 'structured-data',
        }
        imageUrl = image ?? ogImage
      } else {
        const extracted = await ai().extractRecipe({ kind: 'page', url: url.toString(), text: pageText(html) })
        draft = { ...extracted, source_url: url.toString(), image_path: null, source: 'ai' }
        imageUrl = ogImage
      }
      if (imageUrl) draft.image_path = await saveImage(supabase, householdId, imageUrl, url.toString())
      return json({ draft })
    }

    if (Array.isArray(body.images) && body.images.length) {
      const images = (body.images as { data: string; mediaType: string }[]).slice(0, 4)
      const extracted = await ai().extractRecipe({ kind: 'photos', images })
      // a photo of a cookbook page or card isn't a nice dish picture: saved without one
      const draft: Draft = { ...extracted, source_url: null, image_path: null, source: 'ai' }
      return json({ draft })
    }

    return json({ error: 'Send a url or images.' }, 400)
  } catch (e) {
    if (e instanceof AiError) {
      console.error('AI error', e.kind, e.message)
      return json({ error: e.message }, e.kind === 'limit' || e.kind === 'busy' ? 429 : 422)
    }
    if (e instanceof RecipeReadError) return json({ error: e.message }, 422)
    console.error(e)
    return json({ error: (e as Error).message || 'Something went wrong.' }, 500)
  }
})
