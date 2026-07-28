/**
 * Backend endpoints for the self-hosted API (deployable on ECS/Lambda behind an ALB).
 * Both values can be overridden at build time so the same bundle can point at any
 * environment without code changes.
 */
const DEFAULT_API_BASE_URL = 'https://widgetjs.cn/api/v1'

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL

/**
 * WebSocket endpoint used for realtime broadcast channels.
 * Defaults to the `/realtime` path of the API host.
 */
export const REALTIME_URL: string = import.meta.env.VITE_REALTIME_URL ?? defaultRealtimeUrl()

function defaultRealtimeUrl() {
  try {
    const url = new URL(API_BASE_URL)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.pathname = '/realtime'
    url.search = ''
    return url.toString()
  }
  catch {
    return 'ws://localhost:3000/realtime'
  }
}
