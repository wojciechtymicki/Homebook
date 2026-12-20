import type { Ingredient } from './types'

const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅛': 0.125,
}

// Units we recognise, in Polish and English, so "200 g mąki" and "2 cups flour" both parse.
const UNITS = [
  'g', 'kg', 'dag', 'mg', 'ml', 'l', 'dl', 'cl',
  'łyżka', 'łyżki', 'łyżek', 'łyżeczka', 'łyżeczki', 'łyżeczek', 'szklanka', 'szklanki', 'szklanek',
  'szczypta', 'szczypty', 'opakowanie', 'opakowania', 'puszka', 'puszki', 'ząbek', 'ząbki', 'ząbków',
  'plaster', 'plastry', 'pęczek', 'garść', 'kostka', 'kostki', 'szt', 'szt.',
  'tbsp', 'tsp', 'cup', 'cups', 'oz', 'lb', 'lbs', 'pinch', 'clove', 'cloves', 'can', 'cans',
  'slice', 'slices', 'bunch', 'handful', 'pcs', 'pc', 'tablespoon', 'tablespoons', 'teaspoon', 'teaspoons',
]
const UNIT_SET = new Set(UNITS.map((u) => u.toLowerCase()))

function parseNumber(token: string): number | null {
  const t = token.replace(',', '.')
  if (UNICODE_FRACTIONS[t] !== undefined) return UNICODE_FRACTIONS[t]
  const mixedUnicode = t.match(/^(\d+)([½⅓⅔¼¾⅛])$/)
  if (mixedUnicode) return Number(mixedUnicode[1]) + UNICODE_FRACTIONS[mixedUnicode[2]]
  const frac = t.match(/^(\d+)\/(\d+)$/)
  if (frac) return Number(frac[1]) / Number(frac[2])
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t)
  return null
}

/** Parse one line like "200 g mąki pszennej, przesianej" or "1 1/2 cups flour". */
export function parseIngredientLine(line: string): Ingredient | null {
  const raw = line.trim().replace(/^[-•*]\s*/, '')
  if (!raw) return null
  const tokens = raw.split(/\s+/)
  let qty: number | null = null
  let i = 0

  // quantity, possibly "1 1/2" or a range "2-3" (we keep the upper bound)
  const range = tokens[0]?.match(/^(\d+(?:[.,]\d+)?)[-–](\d+(?:[.,]\d+)?)$/)
  if (range) {
    qty = Number(range[2].replace(',', '.'))
    i = 1
  } else {
    const first = tokens[0] ? parseNumber(tokens[0]) : null
    if (first !== null) {
      qty = first
      i = 1
      const second = tokens[1] ? parseNumber(tokens[1]) : null
      if (second !== null && second < 1) {
        qty += second
        i = 2
      }
    } else {
      // "200g" glued together
      const glued = tokens[0]?.match(/^(\d+(?:[.,]\d+)?)([a-ząćęłńóśźż.]+)$/i)
      if (glued && UNIT_SET.has(glued[2].toLowerCase())) {
        qty = Number(glued[1].replace(',', '.'))
        tokens.splice(0, 1, glued[1], glued[2])
        i = 1
      }
    }
  }

  let unit: string | null = null
  if (qty !== null && tokens[i] && UNIT_SET.has(tokens[i].toLowerCase())) {
    unit = tokens[i]
    i += 1
  }

  let rest = tokens.slice(i).join(' ')
  let note: string | null = null
  const comma = rest.indexOf(',')
  if (comma > 0) {
    note = rest.slice(comma + 1).trim() || null
    rest = rest.slice(0, comma).trim()
  }
  const paren = rest.match(/^(.*?)\s*\((.*)\)$/)
  if (paren) {
    rest = paren[1]
    note = [paren[2], note].filter(Boolean).join(', ')
  }
  return { qty, unit, name: rest || raw, note }
}

export function parseIngredients(text: string): Ingredient[] {
  return text.split('\n').map(parseIngredientLine).filter((x): x is Ingredient => x !== null)
}

export function formatQty(qty: number): string {
  const whole = Math.floor(qty)
  const frac = qty - whole
  const nice: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]
  for (const [v, s] of nice) {
    if (Math.abs(frac - v) < 0.02) return whole ? `${whole}${s}` : s
  }
  if (frac < 0.02) return String(whole)
  if (frac > 0.98) return String(whole + 1)
  return String(Math.round(qty * 10) / 10).replace('.', ',')
}

export function formatIngredient(ing: Ingredient, factor = 1): string {
  const parts: string[] = []
  if (ing.qty !== null && ing.qty !== undefined) parts.push(formatQty(ing.qty * factor))
  if (ing.unit) parts.push(ing.unit)
  parts.push(ing.name)
  return parts.join(' ') + (ing.note ? `, ${ing.note}` : '')
}

export function ingredientsToText(list: Ingredient[]): string {
  return list.map((i) => formatIngredient(i)).join('\n')
}
