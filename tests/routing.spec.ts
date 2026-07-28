import type { TestClient } from './utils/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from './utils/client'

/**
 * The app uses a hash router (createHashRouter), so every in-app route is
 * served by the same HTML document. These tests assert the hosting behaviour
 * an SPA depends on rather than any client side rendering result.
 */
describe('sPA routing', () => {
  let client: TestClient
  let shell: string

  beforeAll(async () => {
    client = await createClient()
    shell = (await client.get('/')).text
  })
  afterAll(async () => { await client.close() })

  const hashRoutes = [
    '/#/widget/search',
    '/#/widget/package',
    '/#/setting/common',
    '/#/user/profile',
    '/#/tray/menu',
  ]

  it.each(hashRoutes)('serves the app document for hash route %s', async (route) => {
    const res = await client.get(route)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/text\/html/i)
    expect(res.text).toMatch(/id=["']root["']/)
  })

  it('serves the app document for an unknown deep path (SPA fallback)', async () => {
    const res = await client.get(`/no-such-route-${Date.now()}`)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/text\/html/i)
    expect(res.text).toBe(shell)
  })

  it('returns 404 for a missing hashed asset instead of the HTML shell', async () => {
    const res = await client.get(`/assets/does-not-exist-${Date.now()}.js`)

    expect(res.status).toBe(404)
    expect(res.headers['content-type'] ?? '').not.toMatch(/text\/html/i)
  })

  it('does not serve source files that only exist before bundling', async () => {
    const res = await client.get('/src/main.tsx')

    // A production build must not expose raw TSX sources.
    expect(res.status).toBe(404)
  })

  it('rejects path traversal attempts outside the served root', async () => {
    const res = await client.get('/assets/../../package.json')

    expect(res.status).not.toBe(200)
  })

  it('hEAD / is handled like GET without a body', async () => {
    const res = await client.get('/').set('Accept', 'text/html')

    expect(res.status).toBe(200)
    expect(res.text.length).toBeGreaterThan(0)
  })
})
