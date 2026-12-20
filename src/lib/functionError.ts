/** Turn a supabase.functions.invoke error into words a person can act on. */
export async function functionErrorMessage(error: Error): Promise<string> {
  const ctx = (error as { context?: unknown }).context
  if (ctx instanceof Response) {
    const detail = await ctx.json().catch(() => null)
    if (typeof detail?.error === 'string') return detail.error
    return 'The server took too long or had a problem. Try again.'
  }
  return 'Could not reach the server. Check your connection and try again.'
}
