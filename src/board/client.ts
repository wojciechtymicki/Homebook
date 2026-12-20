// Screen board (dev only): an in-memory stand-in for the Supabase client.
// Used only when the app runs inside screen-board/board.html (?board=<scenario>, or an iframe named "sb:…").
// Nothing here reaches the real project: reads come from fixtures, writes land in memory and vanish on reload,
// and any request to the real Supabase URL is blocked and reported as an error.
import type { SupabaseClient } from '@supabase/supabase-js'
import { GROUPS, HOUSEHOLD, IMAGES, RECIPES, SCENARIOS, importDraft, type Scenario } from './fixtures'

/** The scenario this page runs in, or null outside the board. Survives reloads and in-frame navigation via window.name. */
export function boardScenario(): string | null {
  const fromUrl = new URLSearchParams(location.search).get('board')
  if (fromUrl) return fromUrl
  return window.name.startsWith('sb:') ? window.name.split(':')[1] || 'default' : null
}

type Row = Record<string, unknown>
type Result = { data: unknown; error: { message: string } | null }
type Db = Record<string, Row[]>

const tick = () => new Promise((r) => setTimeout(r, 0))
const never = () => new Promise<never>(() => {})

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

/** Frames share an origin with each other and with your normal dev tab: give each its own storage and block the real backend. */
function isolate() {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(window, name, { value: memoryStorage(), configurable: true })
  }
  const blocked = [import.meta.env.VITE_SUPABASE_URL as string | undefined].filter(Boolean) as string[]
  const realFetch = window.fetch.bind(window)
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (blocked.some((b) => url.startsWith(b))) {
      console.error('Screen board blocked a request to the real backend: ' + url)
      return Promise.reject(new TypeError('Blocked by screen board'))
    }
    return realFetch(input, init)
  }
}

function seed(s: Scenario): Db {
  const recipes = s.data === 'empty' ? [] : s.data === 'single' ? RECIPES.slice(0, 1) : RECIPES
  const groups = s.data === 'empty' ? [] : GROUPS
  return {
    households: [{ ...HOUSEHOLD }],
    household_members: [{ household_id: 'h1', user_id: 'u1', display_name: 'Ola', joined_at: '2026-12-01T10:00:00Z' }],
    recipe_groups: groups.map((g) => ({ ...g })),
    recipes: recipes.map(({ groups: _g, ...r }) => ({ ...r })),
    recipe_group_items: recipes.flatMap((r) => r.groups.map((group_id) => ({ recipe_id: r.id, group_id }))),
  }
}

export function createBoardClient(name: string): SupabaseClient {
  isolate()
  const s = SCENARIOS[name] ?? SCENARIOS.default
  if (!SCENARIOS[name]) console.error(`Screen board: unknown scenario "${name}", using "default"`)
  const db = seed(s)
  const gate = async (key: string): Promise<{ message: string } | null> => {
    await tick()
    if (s.hang?.some((h) => key === h || key.startsWith(h + '.'))) await never()
    const hit = Object.entries(s.fail ?? {}).find(([k]) => key === k || key.startsWith(k + '.'))
    return hit ? { message: hit[1] } : null
  }

  class Query implements PromiseLike<Result> {
    private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
    private payload: Row | Row[] | null = null
    private filters: [string, unknown][] = []
    private orders: [string, boolean][] = []
    private lim: number | null = null
    private mode: 'many' | 'single' | 'maybe' = 'many'
    private table: string
    constructor(table: string) { this.table = table }
    select() { return this }
    insert(rows: Row | Row[]) { this.op = 'insert'; this.payload = rows; return this }
    upsert(rows: Row | Row[]) { this.op = 'upsert'; this.payload = rows; return this }
    update(patch: Row) { this.op = 'update'; this.payload = patch; return this }
    delete() { this.op = 'delete'; return this }
    eq(col: string, val: unknown) { this.filters.push([col, val]); return this }
    order(col: string, opts?: { ascending?: boolean }) { this.orders.push([col, opts?.ascending !== false]); return this }
    limit(n: number) { this.lim = n; return this }
    single() { this.mode = 'single'; return this }
    maybeSingle() { this.mode = 'maybe'; return this }
    then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
      return this.run().then(ok, bad)
    }
    private match = (r: Row) => this.filters.every(([c, v]) => r[c] === v)
    private async run(): Promise<Result> {
      const error = await gate(`${this.table}.${this.op}`)
      if (error) return { data: null, error }
      const rows = (db[this.table] ??= [])
      let out: Row[] = []
      if (this.op === 'insert' || this.op === 'upsert') {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload!]
        const now = new Date().toISOString()
        out = list.map((r) => ({ id: crypto.randomUUID(), created_at: now, updated_at: now, translations: {}, ...r }))
        rows.push(...out)
      } else if (this.op === 'update') {
        out = rows.filter(this.match)
        out.forEach((r) => Object.assign(r, this.payload, { updated_at: new Date().toISOString() }))
      } else if (this.op === 'delete') {
        out = rows.filter(this.match)
        db[this.table] = rows.filter((r) => !out.includes(r))
      } else {
        out = rows.filter(this.match)
        for (const [c, asc] of [...this.orders].reverse()) {
          out = [...out].sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : String(a[c]) > String(b[c]) ? 1 : 0) * (asc ? 1 : -1))
        }
        if (this.lim != null) out = out.slice(0, this.lim)
        if (this.table === 'recipes') {
          out = out.map((r) => ({
            ...r,
            recipe_group_items: db.recipe_group_items.filter((i) => i.recipe_id === r.id).map((i) => ({ group_id: i.group_id })),
          }))
        }
      }
      const copy = structuredClone(out)
      if (this.mode === 'many') return { data: copy, error: null }
      if (this.mode === 'single' && copy.length !== 1) return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned' } }
      return { data: copy[0] ?? null, error: null }
    }
  }

  const session = {
    access_token: 'screen-board',
    refresh_token: 'screen-board',
    token_type: 'bearer',
    expires_in: 3600,
    user: { id: 'u1', email: 'ola@example.com', is_anonymous: true, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
  }

  const auth = {
    async getSession() {
      const error = await gate('auth.getSession')
      const anonFails = s.fail?.['auth.signInAnonymously']
      return { data: { session: anonFails ? null : session }, error }
    },
    async signInAnonymously() {
      const error = await gate('auth.signInAnonymously')
      return { data: { session: error ? null : session, user: error ? null : session.user }, error }
    },
    async signInWithPassword() {
      const error = await gate('auth.signInWithPassword')
      return { data: { session: error ? null : session, user: error ? null : session.user }, error }
    },
    async signUp() {
      const error = await gate('auth.signUp')
      // the "check your email" path: an account without a session
      return { data: { session: name === 'signup-confirm' ? null : session, user: session.user }, error }
    },
    async signOut() { await tick(); return { error: null } },
    onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } } },
  }

  const client = {
    auth,
    from: (table: string) => new Query(table),
    async rpc(fn: string) {
      const error = await gate('rpc.' + fn)
      return { data: null, error }
    },
    storage: {
      from: () => ({
        async createSignedUrl(path: string) {
          await tick()
          return { data: IMAGES[path] ? { signedUrl: IMAGES[path] } : null, error: null }
        },
        async upload(path: string) { const error = await gate('storage.upload'); return { data: error ? null : { path }, error } },
        async remove() { await tick(); return { data: [], error: null } },
      }),
    },
    functions: {
      async invoke(fn: string, opts?: { body?: Row }) {
        const action = (opts?.body?.action as string | undefined) ?? 'import'
        const error = await gate(`functions.${fn}.${action}`)
        if (error) {
          const context = new Response(JSON.stringify({ error: error.message }), { status: 400 })
          return { data: null, error: Object.assign(new Error(error.message), { context }) }
        }
        if (action === 'translate') {
          const r = db.recipes.find((x) => x.id === opts?.body?.recipeId)
          if (r) {
            const other = r.language === 'pl' ? 'en' : 'pl'
            r.translations = { [other]: { title: `${r.title} (${other.toUpperCase()})`, description: r.description, ingredients: r.ingredients, steps: r.steps } }
          }
          return { data: { ok: true }, error: null }
        }
        return { data: { draft: importDraft(s.importSource ?? 'structured-data') }, error: null }
      },
    },
    channel() {
      const ch = { on: () => ch, subscribe: () => ch, unsubscribe: async () => 'ok' }
      return ch
    },
    async removeChannel() { return 'ok' },
  }
  return client as unknown as SupabaseClient
}
