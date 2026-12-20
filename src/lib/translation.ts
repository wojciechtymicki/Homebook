// Automatic translation: after a save the app asks the server to translate, in the background.
// This module tracks which recipes are being translated and which failed, for the recipe view.
import { useSyncExternalStore } from 'react'
import type { Lang, Recipe } from './types'

export function otherLang(lang: Lang): Lang {
  return lang === 'pl' ? 'en' : 'pl'
}

export type TranslationState =
  | { status: 'ready' }
  | { status: 'running' }
  | { status: 'failed'; message: string }
  | { status: 'none' }

export function translationState(
  recipe: Pick<Recipe, 'id' | 'language' | 'translations'>,
  running: ReadonlySet<string>,
  failed: ReadonlyMap<string, string>,
): TranslationState {
  if (recipe.translations?.[otherLang(recipe.language)]) return { status: 'ready' }
  if (running.has(recipe.id)) return { status: 'running' }
  const message = failed.get(recipe.id)
  if (message) return { status: 'failed', message }
  return { status: 'none' }
}

interface Snapshot {
  running: ReadonlySet<string>
  failed: ReadonlyMap<string, string>
}

let snapshot: Snapshot = { running: new Set(), failed: new Map() }
const listeners = new Set<() => void>()

function update(fn: (running: Set<string>, failed: Map<string, string>) => void) {
  const running = new Set(snapshot.running)
  const failed = new Map(snapshot.failed)
  fn(running, failed)
  snapshot = { running, failed }
  listeners.forEach((l) => l())
}

export function getTranslationSnapshot(): Snapshot {
  return snapshot
}

/** Run a translation in the background; never throws, records the outcome instead. */
export function startTranslation(recipeId: string, run: () => Promise<void>, onDone: () => void): void {
  update((running, failed) => {
    running.add(recipeId)
    failed.delete(recipeId)
  })
  run()
    .then(() => update((running) => running.delete(recipeId)))
    .catch((e: Error) =>
      update((running, failed) => {
        running.delete(recipeId)
        failed.set(recipeId, e.message || "Couldn't translate this recipe. Try again.")
      }),
    )
    .finally(onDone)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTranslationStore(): Snapshot {
  return useSyncExternalStore(subscribe, getTranslationSnapshot)
}
