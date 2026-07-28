import type { TestClient } from './utils/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from './utils/client'
import { extractScriptSrcs, extractStylesheetHrefs, toServerPath } from './utils/html'

describe('app shell', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() })
  afterAll(async () => { await client.close() })

  it('gET / serves the SPA document', async () => {
    const res = await client.get('/')

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/text\/html/i)
    expect(res.text).toMatch(/<!doctype html>/i)
  })

  it('gET / returns a mount node and a module script for the bundle', async () => {
    const res = await client.get('/')

    expect(res.status).toBe(200)
    // React mounts into #root; without it the app cannot render at all.
    expect(res.text).toMatch(/id=["']root["']/)
    expect(extractScriptSrcs(res.text).length).toBeGreaterThan(0)
  })

  it('gET /index.html serves the same document as /', async () => {
    const [root, indexHtml] = await Promise.all([
      client.get('/'),
      client.get('/index.html'),
    ])

    expect(indexHtml.status).toBe(200)
    expect(indexHtml.headers['content-type']).toMatch(/text\/html/i)
    expect(indexHtml.text).toBe(root.text)
  })

  it('gET / advertises the application title', async () => {
    const res = await client.get('/')

    expect(res.status).toBe(200)
    const title = res.text.match(/<title>([^<]*)<\/title>/i)?.[1]
    expect(title, 'index.html should declare a non-empty <title>').toBeTruthy()
    expect(title!.trim().length).toBeGreaterThan(0)
  })

  it('serves a favicon reference that resolves', async () => {
    const res = await client.get('/')
    const iconRef = res.text.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i)?.[0]
      ?.match(/href=["']([^"']+)["']/i)?.[1]

    expect(iconRef, 'index.html should reference a favicon').toBeTruthy()

    const icon = await client.get(toServerPath(iconRef!))
    expect(icon.status).toBe(200)
  })

  it('gET /favicon.ico is reachable', async () => {
    const res = await client.get('/favicon.ico')

    expect(res.status).toBe(200)
    expect(Number(res.headers['content-length'] ?? 1)).toBeGreaterThan(0)
  })
})

describe('static assets', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() })
  afterAll(async () => { await client.close() })

  it('serves every JS bundle referenced by index.html', async () => {
    const html = await client.get('/')
    const scripts = extractScriptSrcs(html.text).map(toServerPath)

    expect(scripts.length).toBeGreaterThan(0)

    for (const src of scripts) {
      const res = await client.get(src)
      expect(res.status, `${src} should be served`).toBe(200)
      expect(res.headers['content-type']).toMatch(/javascript/i)
      expect(res.text.length).toBeGreaterThan(0)
    }
  })

  it('serves every stylesheet referenced by index.html', async () => {
    const html = await client.get('/')
    const styles = extractStylesheetHrefs(html.text).map(toServerPath)

    expect(styles.length).toBeGreaterThan(0)

    for (const href of styles) {
      const res = await client.get(href)
      expect(res.status, `${href} should be served`).toBe(200)
      expect(res.headers['content-type']).toMatch(/css/i)
    }
  })

  it('the main bundle contains the compiled React application code', async () => {
    const html = await client.get('/')
    const mainScript = extractScriptSrcs(html.text).map(toServerPath)[0]

    const res = await client.get(mainScript)

    expect(res.status).toBe(200)
    // A real build is large and minified; a placeholder/stub would not be.
    expect(res.text.length).toBeGreaterThan(10_000)
  })
})
