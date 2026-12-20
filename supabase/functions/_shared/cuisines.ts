// The fixed list of cuisines a recipe can have. Plain TypeScript with no Deno APIs:
// the app imports this file too, so the two sides never drift apart.

export const CUISINES = [
  { key: 'polish', label: 'Polish', flag: '🇵🇱' },
  { key: 'italian', label: 'Italian', flag: '🇮🇹' },
  { key: 'french', label: 'French', flag: '🇫🇷' },
  { key: 'mediterranean', label: 'Greek & Mediterranean', flag: '🇬🇷' },
  { key: 'spanish', label: 'Spanish', flag: '🇪🇸' },
  { key: 'middle_eastern', label: 'Middle Eastern', flag: '🧆' },
  { key: 'indian', label: 'Indian', flag: '🇮🇳' },
  { key: 'chinese', label: 'Chinese', flag: '🇨🇳' },
  { key: 'japanese', label: 'Japanese', flag: '🇯🇵' },
  { key: 'thai_vietnamese', label: 'Thai & Vietnamese', flag: '🇹🇭' },
  { key: 'mexican', label: 'Mexican', flag: '🇲🇽' },
  { key: 'american', label: 'American', flag: '🇺🇸' },
  { key: 'other', label: 'Other', flag: '🌍' },
] as const

export type Cuisine = (typeof CUISINES)[number]['key']

export const CUISINE_KEYS: readonly Cuisine[] = CUISINES.map((c) => c.key)

export function isCuisine(x: unknown): x is Cuisine {
  return typeof x === 'string' && (CUISINE_KEYS as readonly string[]).includes(x)
}

// Word stems found in schema.org recipeCuisine values, in English and Polish.
const STEMS: [Cuisine, string[]][] = [
  ['polish', ['polish', 'polsk']],
  ['italian', ['italian', 'włos', 'wlos']],
  ['french', ['french', 'francus']],
  ['mediterranean', ['greek', 'grec', 'mediterr', 'śródziem', 'srodziem']],
  ['spanish', ['spanish', 'hiszpa']],
  ['middle_eastern', ['middle east', 'lebanese', 'turkish', 'persian', 'arab', 'bliskowsch', 'libańsk', 'tureck']],
  ['indian', ['indian', 'indyjsk']],
  ['chinese', ['chinese', 'chińsk', 'chinsk']],
  ['japanese', ['japanese', 'japońsk', 'japonsk']],
  ['thai_vietnamese', ['thai', 'vietnam', 'tajsk', 'wietnam']],
  ['mexican', ['mexican', 'tex-mex', 'meksyk']],
  ['american', ['american', 'amerykań', 'amerykan']],
]

/** Map a page's own cuisine tag to our list; null when it isn't clearly one of ours. */
export function cuisineFromText(text: string | string[] | null | undefined): Cuisine | null {
  if (!text) return null
  const t = (Array.isArray(text) ? text.join(' ') : String(text)).toLowerCase()
  if (!t.trim()) return null
  for (const [key, stems] of STEMS) {
    if (stems.some((s) => t.includes(s))) return key
  }
  return null
}
