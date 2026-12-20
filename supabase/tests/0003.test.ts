import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'

const migration = readFileSync(new URL('../migrations/0003_cuisine_and_translations.sql', import.meta.url), 'utf8')

// The parts of 0001 this migration depends on: the recipes table and the old trigger.
const BEFORE = `
create table public.recipes (
  id int primary key,
  title text not null,
  description text,
  servings int not null default 2,
  ingredients jsonb not null default '[]',
  steps jsonb not null default '[]',
  language text not null default 'pl',
  translations jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();
insert into public.recipes (id, title, translations, updated_at)
  values (1, 'Placki', '{"en": {"title": "Pancakes"}}', '2020-01-01T00:00:00Z');
`

type Row = { title: string; translations: Record<string, unknown>; updated_at: Date; cuisine: string | null }

describe('migration 0003', () => {
  let db: PGlite
  const row = async () => (await db.query<Row>('select * from public.recipes where id = 1')).rows[0]

  beforeEach(async () => {
    db = new PGlite()
    await db.exec(BEFORE)
    await db.exec(migration)
  })

  it('saving a translation does not move the recipe up the list', async () => {
    await db.exec(`update public.recipes set translations = '{"en": {"title": "Flapjacks"}}' where id = 1`)
    const r = await row()
    expect(r.updated_at.toISOString()).toBe('2020-01-01T00:00:00.000Z')
    expect(r.translations).toEqual({ en: { title: 'Flapjacks' } })
  })

  it('setting the cuisine does not move the recipe up the list', async () => {
    await db.exec(`update public.recipes set cuisine = 'polish' where id = 1`)
    const r = await row()
    expect(r.updated_at.toISOString()).toBe('2020-01-01T00:00:00.000Z')
    expect(r.cuisine).toBe('polish')
  })

  it('editing the recipe bumps updated_at and clears the old translation', async () => {
    await db.exec(`update public.recipes set title = 'Placki ziemniaczane' where id = 1`)
    const r = await row()
    expect(r.updated_at.getFullYear()).toBeGreaterThan(2020)
    expect(r.translations).toEqual({})
  })

  it('editing servings bumps updated_at but keeps the translation', async () => {
    await db.exec(`update public.recipes set servings = 4 where id = 1`)
    const r = await row()
    expect(r.updated_at.getFullYear()).toBeGreaterThan(2020)
    expect(r.translations).toEqual({ en: { title: 'Pancakes' } })
  })

  it('an edit that also writes translations keeps the new ones', async () => {
    await db.exec(`update public.recipes set title = 'Placki 2', translations = '{"en": {"title": "Pancakes 2"}}' where id = 1`)
    expect((await row()).translations).toEqual({ en: { title: 'Pancakes 2' } })
  })

  it('rejects a cuisine outside the list', async () => {
    await expect(db.exec(`update public.recipes set cuisine = 'klingon' where id = 1`)).rejects.toThrow()
  })

  it('can be run twice', async () => {
    await expect(db.exec(migration)).resolves.toBeDefined()
  })
})
