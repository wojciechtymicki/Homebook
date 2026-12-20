import { describe, expect, it, vi } from 'vitest'
import { getTranslationSnapshot, otherLang, startTranslation, translationState } from './translation'
import type { Recipe } from './types'

const recipe = (over: Partial<Recipe> = {}): Recipe =>
  ({ id: 'r1', language: 'pl', translations: {}, ...over }) as Recipe

describe('otherLang', () => {
  it('flips between Polish and English', () => {
    expect(otherLang('pl')).toBe('en')
    expect(otherLang('en')).toBe('pl')
  })
})

describe('translationState', () => {
  const none = new Set<string>()
  const noFail = new Map<string, string>()

  it('is ready when the other language is stored', () => {
    const r = recipe({ translations: { en: { title: 'Pancakes', description: null, ingredients: [], steps: [] } } })
    expect(translationState(r, none, noFail)).toEqual({ status: 'ready' })
  })
  it('is running while a translation is in flight', () => {
    expect(translationState(recipe(), new Set(['r1']), noFail)).toEqual({ status: 'running' })
  })
  it('reports the failure message', () => {
    expect(translationState(recipe(), none, new Map([['r1', 'Nope']]))).toEqual({ status: 'failed', message: 'Nope' })
  })
  it('is none otherwise', () => {
    expect(translationState(recipe(), none, noFail)).toEqual({ status: 'none' })
  })
})

describe('startTranslation', () => {
  it('marks the recipe running, then failed with the message when it fails', async () => {
    const limit = "Today's free AI limit is used up. Try again tomorrow."
    let reject!: (e: Error) => void
    const run = () => new Promise<void>((_, rej) => (reject = rej))
    const onDone = vi.fn()
    startTranslation('r9', run, onDone)
    expect(getTranslationSnapshot().running.has('r9')).toBe(true)
    reject(new Error(limit))
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled())
    const snap = getTranslationSnapshot()
    expect(snap.running.has('r9')).toBe(false)
    expect(snap.failed.get('r9')).toBe(limit)
  })

  it('clears an earlier failure when it succeeds', async () => {
    startTranslation('r8', () => Promise.reject(new Error('x')), () => {})
    await vi.waitFor(() => expect(getTranslationSnapshot().failed.has('r8')).toBe(true))
    const onDone = vi.fn()
    startTranslation('r8', () => Promise.resolve(), onDone)
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(getTranslationSnapshot().failed.has('r8')).toBe(false)
  })
})
