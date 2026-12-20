import { describe, expect, it } from 'vitest'
import { functionErrorMessage } from './functionError'

const withContext = (res: Response) => Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: res })

describe('functionErrorMessage', () => {
  it("uses the function's own message", async () => {
    const res = new Response(JSON.stringify({ error: "Today's free AI limit is used up. Try again tomorrow." }), { status: 429 })
    expect(await functionErrorMessage(withContext(res))).toBe("Today's free AI limit is used up. Try again tomorrow.")
  })

  it('explains a function that was cut off without a message', async () => {
    const res = new Response('WORKER_LIMIT', { status: 546 })
    expect(await functionErrorMessage(withContext(res))).toBe('The server took too long or had a problem. Try again.')
  })

  it('explains a request that never reached the server', async () => {
    expect(await functionErrorMessage(new Error('Failed to send a request to the Edge Function'))).toBe(
      'Could not reach the server. Check your connection and try again.',
    )
  })
})
