import type { Server } from 'node:http'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import request from 'supertest'

export interface TestClient {
  post: (path: string) => request.Test
  get: (path: string) => request.Test
  patch: (path: string) => request.Test
  put: (path: string) => request.Test
  delete: (path: string) => request.Test
  close: () => Promise<void>
}

/**
 * Deployed mode: hit the real deployed app over HTTP.
 */
class RemoteClient implements TestClient {
  constructor(private baseUrl: string) {}
  post(p: string) { return request(this.baseUrl).post(p) }
  get(p: string) { return request(this.baseUrl).get(p) }
  patch(p: string) { return request(this.baseUrl).patch(p) }
  put(p: string) { return request(this.baseUrl).put(p) }
  delete(p: string) { return request(this.baseUrl).delete(p) }
  async close() {}
}

// This package is ESM ("type": "module"), so derive the directory from import.meta.
const TESTS_UTILS_DIR = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = path.resolve(TESTS_UTILS_DIR, '..', '..')
const DIST_DIR = path.join(PROJECT_ROOT, 'dist')

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

/**
 * This project is a static single page application (Vite + React + hash router).
 * "Booting the app" therefore means producing the production bundle and serving
 * it over HTTP the same way a static host (GitHub Pages / S3 / nginx / ALB)
 * would in the deployed environment.
 */
function buildAppIfNeeded() {
  const indexHtml = path.join(DIST_DIR, 'index.html')
  if (existsSync(indexHtml)) { return }

  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  })

  if (!existsSync(indexHtml)) { throw new Error(`Build did not produce ${indexHtml}`) }
}

/**
 * Local mode: build + serve the app in-process on an ephemeral port.
 */
class LocalClient implements TestClient {
  private server?: Server

  async init() {
    buildAppIfNeeded()

    this.server = createServer((req, res) => {
      let pathname: string
      try {
        pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
      }
      catch {
        res.writeHead(400).end('Bad Request')
        return
      }

      if (pathname.endsWith('/')) { pathname += 'index.html' }

      // Resolve inside dist only, so traversal attempts cannot escape the root.
      const resolved = path.join(DIST_DIR, path.normalize(pathname))
      const isInsideDist = resolved === DIST_DIR || resolved.startsWith(DIST_DIR + path.sep)

      const send = (status: number, file: string) => {
        const body = readFileSync(file)
        res.writeHead(status, {
          'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
          'Content-Length': body.length,
        })
        res.end(req.method === 'HEAD' ? undefined : body)
      }

      if (isInsideDist && existsSync(resolved) && statSync(resolved).isFile()) {
        send(200, resolved)
        return
      }

      // Static hosts serve missing asset paths as 404, but unknown non-asset
      // routes fall back to index.html so the SPA router can take over.
      if (path.extname(pathname)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found')
        return
      }
      send(200, path.join(DIST_DIR, 'index.html'))
    })

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject)
      this.server!.listen(0, '127.0.0.1', () => resolve())
    })
  }

  private get target() {
    if (!this.server) { throw new Error('LocalClient.init() was not awaited') }
    return this.server
  }

  post(p: string) { return request(this.target).post(p) }
  get(p: string) { return request(this.target).get(p) }
  patch(p: string) { return request(this.target).patch(p) }
  put(p: string) { return request(this.target).put(p) }
  delete(p: string) { return request(this.target).delete(p) }

  async close() {
    if (!this.server) { return }
    await new Promise<void>(resolve => this.server!.close(() => resolve()))
    this.server = undefined
  }
}

export async function createClient(): Promise<TestClient> {
  const appUrl = process.env.APP_URL
  if (appUrl) {
    console.log(`[test] Running against deployed app: ${appUrl}`)
    return new RemoteClient(appUrl.replace(/\/+$/, ''))
  }
  console.log('[test] Running locally with in-memory mocks')
  const client = new LocalClient()
  await client.init()
  return client
}
