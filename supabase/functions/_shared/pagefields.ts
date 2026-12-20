import type { Cuisine } from './cuisines.ts'

// Recipe pages without schema.org data but with Drupal recipe fields (kwestiasmaku.com and
// similar Polish sites): read the ingredient and step lists directly, without AI.

export interface FieldRecipe {
  title: string
  description: string | null
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  ingredients: string[]
  steps: string[]
  image: string | null
  /** not on the page; the translation step fills it in */
  cuisine: Cuisine | null
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

// inline tags (bold, links) vanish without a gap; other tags become a space
const text = (html: string) =>
  decode(html.replace(/<\/?(strong|b|em|i|a|span|u)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

/** Every <li> in the field with this name, across all its lists (sites split ingredients into groups). */
function fieldItems(html: string, field: string): string[] {
  const start = html.search(new RegExp(`class="[^"]*field-name-field-${field}\\b`, 'i'))
  if (start < 0) return []
  // the field ends where the next field or section heading begins
  const rest = html.slice(start + 1)
  const end = rest.search(/class="[^"]*\bfield-name-field-|<h3\b/i)
  const block = end < 0 ? rest : rest.slice(0, end)
  return [...block.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((li) => text(li[1])).filter(Boolean)
}

function fieldText(html: string, field: string): string {
  const m = html.match(new RegExp(`class="[^"]*field-name-field-${field}\\b[^"]*"[^>]*>([\\s\\S]*?)</div>`, 'i'))
  return m ? text(m[1]) : ''
}

const meta = (html: string, prop: string) =>
  html.match(new RegExp(`<meta[^>]+property=["']og:${prop}["'][^>]+content=["']([^"']+)`, 'i'))?.[1] ?? null

export function fromRecipeFields(html: string): FieldRecipe | null {
  const ingredients = fieldItems(html, 'skladniki')
  const steps = fieldItems(html, 'przygotowanie')
  if (!ingredients.length || !steps.length) return null
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
  const title = (h1 && text(h1)) || decode(meta(html, 'title') ?? '')
  if (!title) return null
  const servings = parseInt(fieldText(html, 'ilosc-porcji'), 10)
  return {
    title,
    description: null,
    servings: Number.isFinite(servings) && servings > 0 ? servings : null,
    prep_minutes: null,
    cook_minutes: null,
    ingredients,
    steps,
    image: meta(html, 'image'),
    cuisine: null,
  }
}
