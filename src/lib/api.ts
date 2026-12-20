import { supabase } from './supabase'
import type { Cuisine } from './cuisine'
import type { Household, Recipe, RecipeDraft, RecipeGroup } from './types'

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

export async function getMyHousehold(): Promise<Household | null> {
  const res = await supabase.from('households').select('id, name, invite_code').limit(1).maybeSingle()
  return check(res)
}

export async function createHousehold(name: string, displayName: string) {
  return check(await supabase.rpc('create_household', { p_name: name, p_display_name: displayName }))
}

export async function joinHousehold(code: string, displayName: string) {
  return check(await supabase.rpc('join_household', { p_code: code, p_display_name: displayName }))
}

export async function listMembers(householdId: string) {
  const res = await supabase
    .from('household_members')
    .select('user_id, display_name, joined_at')
    .eq('household_id', householdId)
  return check(res) ?? []
}

const RECIPE_SELECT = '*, recipe_group_items(group_id)'

export async function listRecipes(householdId: string): Promise<Recipe[]> {
  const res = await supabase
    .from('recipes')
    .select(RECIPE_SELECT)
    .eq('household_id', householdId)
    .order('updated_at', { ascending: false })
  return (check(res) ?? []) as Recipe[]
}

export async function getRecipe(id: string): Promise<Recipe> {
  return check(await supabase.from('recipes').select(RECIPE_SELECT).eq('id', id).single()) as Recipe
}

export async function saveRecipe(
  householdId: string,
  draft: RecipeDraft,
  groupIds: string[],
  id?: string,
): Promise<string> {
  let recipeId = id
  // every save starts the translation afresh (the app re-translates right after)
  if (id) {
    check(await supabase.from('recipes').update({ ...draft, translations: {} }).eq('id', id))
  } else {
    const row = check(
      await supabase.from('recipes').insert({ ...draft, household_id: householdId }).select('id').single(),
    )
    recipeId = (row as { id: string }).id
  }
  await setRecipeGroups(recipeId!, groupIds)
  return recipeId!
}

export async function setRecipeGroups(recipeId: string, groupIds: string[]) {
  check(await supabase.from('recipe_group_items').delete().eq('recipe_id', recipeId))
  if (groupIds.length) {
    check(
      await supabase
        .from('recipe_group_items')
        .insert(groupIds.map((group_id) => ({ recipe_id: recipeId, group_id }))),
    )
  }
}

export async function toggleGroup(recipeId: string, groupId: string, on: boolean) {
  if (on) {
    check(await supabase.from('recipe_group_items').upsert({ recipe_id: recipeId, group_id: groupId }))
  } else {
    check(
      await supabase.from('recipe_group_items').delete().eq('recipe_id', recipeId).eq('group_id', groupId),
    )
  }
}

export async function deleteRecipe(recipe: Recipe) {
  if (recipe.image_path) await supabase.storage.from('recipe-images').remove([recipe.image_path])
  check(await supabase.from('recipes').delete().eq('id', recipe.id))
}

export async function listGroups(householdId: string): Promise<RecipeGroup[]> {
  const res = await supabase
    .from('recipe_groups')
    .select('*')
    .eq('household_id', householdId)
    .order('sort_order')
    .order('name')
  return (check(res) ?? []) as RecipeGroup[]
}

export async function createGroup(householdId: string, name: string, emoji: string | null, sortOrder: number) {
  check(
    await supabase
      .from('recipe_groups')
      .insert({ household_id: householdId, name, emoji, sort_order: sortOrder }),
  )
}

export async function updateGroup(id: string, patch: Partial<Pick<RecipeGroup, 'name' | 'emoji'>>) {
  check(await supabase.from('recipe_groups').update(patch).eq('id', id))
}

export async function deleteGroup(id: string) {
  check(await supabase.from('recipe_groups').delete().eq('id', id))
}

/** Shrink a phone photo before upload so storage stays small and pages load fast. */
export async function shrinkImage(file: File, maxSide = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read image'))), 'image/jpeg', 0.82),
  )
}

export async function uploadRecipeImage(householdId: string, file: File): Promise<string> {
  const blob = await shrinkImage(file)
  const path = `${householdId}/${crypto.randomUUID()}.jpg`
  check(await supabase.storage.from('recipe-images').upload(path, blob, { contentType: 'image/jpeg' }))
  return path
}

const urlCache = new Map<string, { url: string; expires: number }>()

export async function imageUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path)
  if (hit && hit.expires > Date.now()) return hit.url
  const { data } = await supabase.storage.from('recipe-images').createSignedUrl(path, 60 * 60 * 24)
  if (!data) return null
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + 60 * 60 * 23 * 1000 })
  return data.signedUrl
}

/** Ask the server to translate a saved recipe into the other language and store it. */
export async function requestTranslation(recipeId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('import-recipe', { body: { action: 'translate', recipeId } })
  if (error) {
    const ctx = (error as { context?: Response }).context
    const detail = ctx ? await ctx.json().catch(() => null) : null
    throw new Error(detail?.error ?? error.message)
  }
}

export interface ImportDraft {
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

async function callImport(body: Record<string, unknown>): Promise<ImportDraft> {
  const { data, error } = await supabase.functions.invoke('import-recipe', { body })
  if (error) {
    // the function returns { error } with a non-2xx status; surface its message
    const ctx = (error as { context?: Response }).context
    const detail = ctx ? await ctx.json().catch(() => null) : null
    throw new Error(detail?.error ?? error.message)
  }
  return (data as { draft: ImportDraft }).draft
}

export function importFromUrl(householdId: string, url: string) {
  return callImport({ householdId, url })
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

export async function importFromPhotos(householdId: string, files: File[]) {
  const images = await Promise.all(
    files.slice(0, 4).map(async (f) => ({ data: await blobToBase64(await shrinkImage(f, 2000)), mediaType: 'image/jpeg' })),
  )
  return callImport({ householdId, images })
}
