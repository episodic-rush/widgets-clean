import consola from 'consola'
import { REALTIME_URL } from '@/lib/api-config'

export type ChannelStatus = 'SUBSCRIBED' | 'CLOSED' | 'CHANNEL_ERROR'

export interface RealtimeMessage<T = any> {
  /** Channel (topic) the message belongs to. */
  channel: string
  /** Event name inside the channel, e.g. `wechat-login`. */
  event: string
  payload: T
}

type MessageHandler = (message: RealtimeMessage) => void

const RECONNECT_DELAY_MS = 2000
const MAX_RECONNECT_DELAY_MS = 30_000

/**
 * Minimal multiplexed realtime client over a plain WebSocket.
 *
 * The server (any `ws`-based endpoint behind an ALB) is expected to accept
 * `{ type: 'subscribe' | 'unsubscribe', channel }` frames and to push
 * `{ channel, event, payload }` frames back.
 */
class RealtimeClient {
  private socket: WebSocket | null = null
  private handlers = new Map<string, Set<MessageHandler>>()
  private reconnectDelay = RECONNECT_DELAY_MS
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private pendingFrames: string[] = []

  private get isOpen() {
    return this.socket?.readyState === WebSocket.OPEN
  }

  private connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return
    }

    try {
      this.socket = new WebSocket(REALTIME_URL)
    }
    catch (error) {
      consola.warn('Realtime connection failed', error)
      this.scheduleReconnect()
      return
    }

    this.socket.onopen = () => {
      this.reconnectDelay = RECONNECT_DELAY_MS
      // (Re)subscribe every known channel and flush queued frames.
      this.handlers.forEach((_, channel) => this.send({ type: 'subscribe', channel }))
      const queued = this.pendingFrames
      this.pendingFrames = []
      queued.forEach(frame => this.socket?.send(frame))
    }

    this.socket.onmessage = (event) => {
      let message: RealtimeMessage
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : '')
      }
      catch {
        consola.warn('Received malformed realtime frame')
        return
      }
      if (!message?.channel) { return }
      this.handlers.get(message.channel)?.forEach((handler) => {
        try {
          handler(message)
        }
        catch (error) {
          consola.error('Realtime handler failed', error)
        }
      })
    }

    this.socket.onerror = () => {
      consola.warn('Realtime socket error')
    }

    this.socket.onclose = () => {
      this.socket = null
      if (this.handlers.size > 0) { this.scheduleReconnect() }
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) { return }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, this.reconnectDelay)
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, MAX_RECONNECT_DELAY_MS)
  }

  private send(frame: Record<string, unknown>) {
    const data = JSON.stringify(frame)
    if (this.isOpen) {
      this.socket!.send(data)
    }
    else {
      this.pendingFrames.push(data)
      this.connect()
    }
  }

  /**
   * Subscribe to a channel. Returns an unsubscribe function.
   */
  subscribe(channel: string, handler: MessageHandler, onStatus?: (status: ChannelStatus) => void) {
    let handlers = this.handlers.get(channel)
    if (!handlers) {
      handlers = new Set()
      this.handlers.set(channel, handlers)
    }
    handlers.add(handler)

    this.send({ type: 'subscribe', channel })
    this.connect()
    onStatus?.('SUBSCRIBED')

    return () => {
      const current = this.handlers.get(channel)
      if (!current) { return }
      current.delete(handler)
      if (current.size === 0) {
        this.handlers.delete(channel)
        if (this.isOpen) { this.send({ type: 'unsubscribe', channel }) }
      }
      onStatus?.('CLOSED')
      if (this.handlers.size === 0) { this.close() }
    }
  }

  close() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.socket?.close()
    this.socket = null
  }
}

export const realtime = new RealtimeClient()
