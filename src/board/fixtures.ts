// Screen board (dev only): sample data and scenarios for frames. Never imported by production code paths.
import type { Household, Recipe, RecipeGroup } from '../lib/types'
import type { ImportDraft } from '../lib/api'

export interface Scenario {
  data: 'full' | 'empty' | 'single'
  /** "<area>.<op>" -> error message, e.g. "recipes.insert", "functions.import-recipe", "auth.signInAnonymously". */
  fail?: Record<string, string>
  /** "<area>.<op>" calls that never resolve, to show busy states. */
  hang?: string[]
  /** What an import returns. */
  importSource?: 'structured-data' | 'ai'
}

export const SCENARIOS: Record<string, Scenario> = {
  default: { data: 'full' },
  empty: { data: 'empty' },
  single: { data: 'single' },
  unconfigured: { data: 'full' },
  loading: { data: 'full', hang: ['auth.getSession'] },
  'start-error': { data: 'full', fail: { 'auth.signInAnonymously': 'Anonymous sign-ins are disabled' } },
  'import-busy': { data: 'full', hang: ['functions.import-recipe'] },
  'import-error': { data: 'full', fail: { 'functions.import-recipe': "We couldn't find a recipe on that page." } },
  'import-ai': { data: 'full', importSource: 'ai' },
  'save-busy': { data: 'full', hang: ['recipes.update', 'recipes.insert'] },
  'save-error': { data: 'full', fail: { 'recipes.update': 'Failed to fetch', 'recipes.insert': 'Failed to fetch' } },
  'translate-busy': { data: 'full', hang: ['functions.import-recipe'] },
  'translate-error': { data: 'full', fail: { 'functions.import-recipe': 'The translator is busy. Try again in a minute.' } },
  'groups-error': { data: 'full', fail: { 'recipe_groups.insert': 'duplicate key value violates unique constraint "recipe_groups_name_key"' } },
  'login-error': { data: 'full', fail: { 'auth.signInWithPassword': 'Invalid login credentials' } },
  'signup-confirm': { data: 'full' },
  'setup-error': { data: 'full', fail: { 'rpc.join_household': 'Invalid invite code' } },
}

const art = (a: string, b: string, emoji: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
      `<rect width="800" height="500" fill="url(#g)"/><circle cx="400" cy="250" r="165" fill="rgba(255,255,255,.18)"/>` +
      `<text x="400" y="305" font-size="150" text-anchor="middle">${emoji}</text></svg>`,
  )

export const IMAGES: Record<string, string> = {
  'h1/zurek.jpg': art('#e9c46a', '#b5651d', '🥣'),
  'h1/pierogi.jpg': art('#f4e3c1', '#d4a373', '🥟'),
  'h1/shakshuka.jpg': art('#e76f51', '#9d0208', '🍳'),
  'h1/curry.jpg': art('#a7c957', '#386641', '🍛'),
  'h1/pomidorowa.jpg': art('#f28482', '#c1121f', '🍅'),
}

export const HOUSEHOLD: Household = { id: 'h1', name: 'Our kitchen', invite_code: 'KX7P2Q' }

export const GROUPS: RecipeGroup[] = [
  { id: 'g-dinners', household_id: 'h1', name: 'Dinners', emoji: '🍝', sort_order: 0 },
  { id: 'g-soups', household_id: 'h1', name: 'Soups', emoji: '🍲', sort_order: 1 },
  { id: 'g-desserts', household_id: 'h1', name: 'Desserts', emoji: '🍰', sort_order: 2 },
  { id: 'g-quick', household_id: 'h1', name: 'Quick', emoji: '⚡', sort_order: 3 },
]

const base = { household_id: 'h1', created_by: 'u1', source_url: null as string | null }
const ts = (d: number) => new Date(Date.UTC(2026, 11, d, 18)).toISOString()

export const RECIPES: (Recipe & { groups: string[] })[] = [
  {
    ...base,
    id: 'r-zurek',
    title: 'Żurek',
    description: 'Kwaśna zupa na zakwasie z białą kiełbasą i jajkiem.',
    servings: 4,
    prep_minutes: 20,
    cook_minutes: 40,
    language: 'pl',
    cuisine: 'polish',
    image_path: 'h1/zurek.jpg',
    source_url: 'https://www.kwestiasmaku.com/przepis/zurek',
    ingredients: [
      { qty: 500, unit: 'ml', name: 'zakwasu na żurek' },
      { qty: 300, unit: 'g', name: 'białej kiełbasy' },
      { qty: 1, unit: 'l', name: 'bulionu' },
      { qty: 4, unit: null, name: 'jajka', note: 'ugotowane na twardo' },
      { qty: 2, unit: 'ząbki', name: 'czosnku' },
      { qty: 1, unit: 'łyżka', name: 'majeranku' },
    ],
    steps: [
      'Kiełbasę zalej bulionem i gotuj 20 minut. Wyjmij i pokrój w plastry.',
      'Wlej zakwas, dodaj przeciśnięty czosnek i majeranek. Gotuj 10 minut.',
      'Podawaj z kiełbasą i połówkami jajek.',
    ],
    translations: {
      en: {
        title: 'Żurek (sour rye soup)',
        description: 'Sour rye soup with white sausage and egg.',
        ingredients: [
          { qty: 500, unit: 'ml', name: 'rye sourdough starter' },
          { qty: 300, unit: 'g', name: 'white sausage' },
          { qty: 1, unit: 'l', name: 'stock' },
          { qty: 4, unit: null, name: 'eggs', note: 'hard-boiled' },
          { qty: 2, unit: 'cloves', name: 'garlic' },
          { qty: 1, unit: 'tbsp', name: 'marjoram' },
        ],
        steps: [
          'Simmer the sausage in the stock for 20 minutes. Take it out and slice it.',
          'Pour in the starter, add crushed garlic and marjoram. Simmer for 10 minutes.',
          'Serve with the sausage and halved eggs.',
        ],
      },
    },
    created_at: ts(2),
    updated_at: ts(18),
    groups: ['g-soups', 'g-dinners'],
  },
  {
    ...base,
    id: 'r-aglio',
    title: 'Spaghetti aglio e olio',
    description: 'Garlic, chili and good olive oil. Ready before the water cools down.',
    servings: 2,
    prep_minutes: 5,
    cook_minutes: 12,
    language: 'en',
    cuisine: 'italian',
    image_path: null,
    ingredients: [
      { qty: 200, unit: 'g', name: 'spaghetti' },
      { qty: 4, unit: 'cloves', name: 'garlic', note: 'thinly sliced' },
      { qty: 0.5, unit: 'tsp', name: 'chili flakes' },
      { qty: 4, unit: 'tbsp', name: 'olive oil' },
      { qty: null, unit: null, name: 'parsley' },
    ],
    steps: ['Cook the pasta in salted water.', 'Warm the oil with garlic and chili until golden.', 'Toss with pasta, a splash of pasta water and parsley.'],
    translations: {},
    created_at: ts(5),
    updated_at: ts(17),
    groups: ['g-dinners', 'g-quick'],
  },
  {
    ...base,
    id: 'r-pierogi',
    title: 'Pierogi ruskie',
    description: 'Z ziemniakami, twarogiem i smażoną cebulką.',
    servings: 6,
    prep_minutes: 60,
    cook_minutes: 20,
    language: 'pl',
    cuisine: 'polish',
    image_path: 'h1/pierogi.jpg',
    ingredients: [
      { qty: 500, unit: 'g', name: 'mąki' },
      { qty: 250, unit: 'ml', name: 'ciepłej wody' },
      { qty: 500, unit: 'g', name: 'ziemniaków' },
      { qty: 250, unit: 'g', name: 'twarogu' },
      { qty: 2, unit: null, name: 'cebule' },
    ],
    steps: ['Zagnieć ciasto z mąki i wody.', 'Wymieszaj ziemniaki z twarogiem i podsmażoną cebulą.', 'Lep pierogi i gotuj, aż wypłyną.'],
    translations: {
      en: {
        title: 'Pierogi ruskie',
        description: 'With potato, farmer cheese and fried onion.',
        ingredients: [
          { qty: 500, unit: 'g', name: 'flour' },
          { qty: 250, unit: 'ml', name: 'warm water' },
          { qty: 500, unit: 'g', name: 'potatoes' },
          { qty: 250, unit: 'g', name: 'farmer cheese' },
          { qty: 2, unit: null, name: 'onions' },
        ],
        steps: ['Knead a dough from flour and water.', 'Mix potatoes with cheese and fried onion.', 'Fill, seal and boil until they float.'],
      },
    },
    created_at: ts(3),
    updated_at: ts(16),
    groups: ['g-dinners'],
  },
  {
    ...base,
    id: 'r-shakshuka',
    title: 'Shakshuka',
    description: 'Eggs poached in a spiced tomato and pepper sauce.',
    servings: 2,
    prep_minutes: 10,
    cook_minutes: 20,
    language: 'en',
    cuisine: 'middle_eastern',
    image_path: 'h1/shakshuka.jpg',
    ingredients: [
      { qty: 400, unit: 'g', name: 'chopped tomatoes' },
      { qty: 1, unit: null, name: 'red pepper' },
      { qty: 4, unit: null, name: 'eggs' },
      { qty: 1, unit: 'tsp', name: 'cumin' },
      { qty: 1, unit: 'tsp', name: 'paprika' },
    ],
    steps: ['Soften the pepper with the spices.', 'Add tomatoes and simmer 10 minutes.', 'Make wells, crack in the eggs, cover until set.'],
    translations: {
      pl: {
        title: 'Szakszuka',
        description: 'Jajka w pikantnym sosie z pomidorów i papryki.',
        ingredients: [
          { qty: 400, unit: 'g', name: 'krojonych pomidorów' },
          { qty: 1, unit: null, name: 'czerwona papryka' },
          { qty: 4, unit: null, name: 'jajka' },
          { qty: 1, unit: 'łyżeczka', name: 'kuminu' },
          { qty: 1, unit: 'łyżeczka', name: 'papryki słodkiej' },
        ],
        steps: ['Podsmaż paprykę z przyprawami.', 'Dodaj pomidory i duś 10 minut.', 'Zrób dołki, wbij jajka i przykryj, aż się zetną.'],
      },
    },
    created_at: ts(6),
    updated_at: ts(15),
    groups: ['g-dinners', 'g-quick'],
  },
  {
    ...base,
    id: 'r-sernik',
    title: 'Sernik',
    description: 'Klasyczny sernik na kruchym spodzie.',
    servings: 10,
    prep_minutes: 30,
    cook_minutes: 60,
    language: 'pl',
    cuisine: 'polish',
    image_path: null,
    ingredients: [
      { qty: 1, unit: 'kg', name: 'twarogu sernikowego' },
      { qty: 5, unit: null, name: 'jajek' },
      { qty: 200, unit: 'g', name: 'cukru' },
      { qty: 100, unit: 'g', name: 'masła' },
    ],
    steps: ['Utrzyj masło z cukrem.', 'Dodawaj jajka i twaróg.', 'Piecz 60 minut w 170°C.'],
    translations: {
      en: {
        title: 'Polish cheesecake',
        description: 'Classic baked cheesecake on a shortcrust base.',
        ingredients: [
          { qty: 1, unit: 'kg', name: 'curd cheese' },
          { qty: 5, unit: null, name: 'eggs' },
          { qty: 200, unit: 'g', name: 'sugar' },
          { qty: 100, unit: 'g', name: 'butter' },
        ],
        steps: ['Cream butter with sugar.', 'Add eggs and cheese.', 'Bake 60 minutes at 170°C.'],
      },
    },
    created_at: ts(4),
    updated_at: ts(14),
    groups: ['g-desserts'],
  },
  {
    ...base,
    id: 'r-curry',
    title: 'Green Thai curry',
    description: 'Chicken, green curry paste and coconut milk.',
    servings: 4,
    prep_minutes: 15,
    cook_minutes: 25,
    language: 'en',
    cuisine: 'thai_vietnamese',
    image_path: 'h1/curry.jpg',
    ingredients: [
      { qty: 500, unit: 'g', name: 'chicken thighs' },
      { qty: 3, unit: 'tbsp', name: 'green curry paste' },
      { qty: 400, unit: 'ml', name: 'coconut milk' },
      { qty: 1, unit: null, name: 'lime' },
    ],
    steps: ['Fry the paste until fragrant.', 'Add chicken, then coconut milk.', 'Simmer 15 minutes and finish with lime.'],
    translations: {},
    created_at: ts(7),
    updated_at: ts(13),
    groups: ['g-dinners'],
  },
  {
    ...base,
    id: 'r-pomidorowa',
    title: 'Pomidorowa',
    description: 'Zupa pomidorowa z ryżem, jak u babci.',
    servings: 4,
    prep_minutes: 10,
    cook_minutes: 30,
    language: 'pl',
    cuisine: 'polish',
    image_path: 'h1/pomidorowa.jpg',
    ingredients: [
      { qty: 1, unit: 'l', name: 'rosołu' },
      { qty: 200, unit: 'g', name: 'koncentratu pomidorowego' },
      { qty: 100, unit: 'g', name: 'ryżu' },
      { qty: 100, unit: 'ml', name: 'śmietany' },
    ],
    steps: ['Zagotuj rosół z koncentratem.', 'Zabiel śmietaną.', 'Podawaj z ugotowanym ryżem.'],
    translations: {},
    created_at: ts(8),
    updated_at: ts(12),
    groups: ['g-soups', 'g-quick'],
  },
]

export function importDraft(source: 'structured-data' | 'ai'): ImportDraft {
  return {
    title: 'Chłodnik litewski',
    description: 'Zimna zupa z botwinki na kefirze.',
    servings: 4,
    prep_minutes: 25,
    cook_minutes: 15,
    ingredients: ['1 pęczek botwinki', '1 l kefiru', '1 ogórek', '3 rzodkiewki', 'koperek', '2 jajka na twardo'],
    steps: ['Ugotuj botwinkę i wystudź.', 'Wymieszaj z kefirem i pokrojonymi warzywami.', 'Podawaj schłodzony z jajkiem.'],
    language: 'pl',
    source_url: source === 'ai' ? null : 'https://www.przepisy.pl/przepis/chlodnik-litewski',
    image_path: null,
    source,
    cuisine: 'polish',
  }
}
