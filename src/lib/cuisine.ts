// The cuisine list lives with the server code so both sides share one copy.
import { CUISINES, type Cuisine } from '../../supabase/functions/_shared/cuisines.ts'

export { CUISINES, isCuisine, type Cuisine } from '../../supabase/functions/_shared/cuisines.ts'

export function cuisineLabel(key: Cuisine | null | undefined): string | null {
  const c = CUISINES.find((x) => x.key === key)
  return c ? `${c.flag} ${c.label}` : null
}
