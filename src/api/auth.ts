import type {
  AuthChangeEvent,
  AuthError,
  AuthResponse,
  AuthSession,
  AuthUser,
  AuthUserMetadata,
  SignInCredentials,
} from '@/model/auth'
import axios from 'axios'
import consola from 'consola'
import { API_BASE_URL } from '@/lib/api-config'

const STORAGE_KEY = 'widget-js.auth.session'
/** Refresh the access token this many seconds before it actually expires. */
const REFRESH_MARGIN_SECONDS = 60

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10_000,
  withCredentials: true,
})

type AuthListener = (event: AuthChangeEvent, session: AuthSession | null) => void

function toAuthError(error: unknown): AuthError {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string, msg?: string } | undefined
    return {
      message: data?.message ?? data?.msg ?? error.message,
      status: error.response?.status,
    }
  }
  if (error instanceof Error) {
    return { message: error.message }
  }
  return { message: String(error) }
}

/**
 * Session store backed by `localStorage`, mirroring the token handling that the
 * hosted auth SDK used to do for us.
 */
class AuthClient {
  private session: AuthSession | null = null
  private listeners = new Set<AuthListener>()
  private refreshTimer: ReturnType<typeof setTimeout> | null = null
  private autoRefreshEnabled = false

  constructor() {
    this.session = this.readStoredSession()
  }

  private readStoredSession(): AuthSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) { return null }
      const parsed = JSON.parse(raw) as AuthSession
      if (!parsed?.access_token || !parsed?.user) { return null }
      return parsed
    }
    catch (error) {
      consola.warn('Failed to read stored session', error)
      return null
    }
  }

  private persist(session: AuthSession | null) {
    try {
      if (session) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
      }
      else {
        localStorage.removeItem(STORAGE_KEY)
      }
    }
    catch (error) {
      consola.warn('Failed to persist session', error)
    }
  }

  private emit(event: AuthChangeEvent, session: AuthSession | null) {
    this.listeners.forEach((listener) => {
      try {
        listener(event, session)
      }
      catch (error) {
        consola.error('Auth listener failed', error)
      }
    })
  }

  private setSessionInternal(session: AuthSession | null, event: AuthChangeEvent) {
    this.session = session
    this.persist(session)
    if (session && this.autoRefreshEnabled) {
      this.scheduleRefresh()
    }
    if (!session) {
      this.clearRefreshTimer()
    }
    this.emit(event, session)
  }

  private clearRefreshTimer() {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer)
      this.refreshTimer = null
    }
  }

  private scheduleRefresh() {
    this.clearRefreshTimer()
    const expiresAt = this.session?.expires_at
    if (!expiresAt) { return }
    const delayMs = Math.max((expiresAt - REFRESH_MARGIN_SECONDS) * 1000 - Date.now(), 0)
    this.refreshTimer = setTimeout(() => {
      this.refreshSession().catch(error => consola.warn('Token refresh failed', error))
    }, delayMs)
  }

  private normalizeSession(payload: any): AuthSession {
    const expiresIn: number = payload.expires_in ?? payload.expiresIn ?? 3600
    return {
      access_token: payload.access_token ?? payload.accessToken,
      refresh_token: payload.refresh_token ?? payload.refreshToken ?? '',
      token_type: 'bearer',
      expires_in: expiresIn,
      expires_at: payload.expires_at ?? payload.expiresAt
        ?? Math.floor(Date.now() / 1000) + expiresIn,
      user: payload.user,
    }
  }

  /** Subscribe to auth state changes. Returns an unsubscribe handle. */
  onAuthStateChange(listener: AuthListener) {
    this.listeners.add(listener)
    // Replay the current state so late subscribers are in sync.
    listener('INITIAL_SESSION', this.session)
    return {
      data: {
        subscription: {
          unsubscribe: () => this.listeners.delete(listener),
        },
      },
    }
  }

  /** Enable periodic access-token refreshing. */
  startAutoRefresh() {
    this.autoRefreshEnabled = true
    if (this.session) { this.scheduleRefresh() }
  }

  stopAutoRefresh() {
    this.autoRefreshEnabled = false
    this.clearRefreshTimer()
  }

  async getSession(): Promise<AuthResponse<{ session: AuthSession | null }>> {
    return { data: { session: this.session }, error: null }
  }

  /** Adopt a session created elsewhere (e.g. the login window). */
  async setSession(session: AuthSession | null): Promise<AuthResponse<{ session: AuthSession | null }>> {
    if (!session?.access_token) {
      return { data: null, error: { message: '无效的会话信息' } }
    }
    this.setSessionInternal(this.normalizeSession(session), 'SIGNED_IN')
    return { data: { session: this.session }, error: null }
  }

  /** Username/password login handled by the app's own auth service. */
  async signInWithPassword(credentials: SignInCredentials): Promise<AuthResponse<{ session: AuthSession, user: AuthUser }>> {
    try {
      const { data } = await http.post('/auth/login', credentials)
      const payload = data?.data ?? data
      const session = this.normalizeSession(payload)
      this.setSessionInternal(session, 'SIGNED_IN')
      return { data: { session, user: session.user }, error: null }
    }
    catch (error) {
      return { data: null, error: toAuthError(error) }
    }
  }

  async signOut(): Promise<{ error: AuthError | null }> {
    try {
      await http.post('/auth/logout', null, this.authHeaders())
      return { error: null }
    }
    catch (error) {
      // A failed server call must not keep the user locked in the app.
      consola.warn('Logout request failed, clearing local session anyway', error)
      return { error: null }
    }
    finally {
      this.stopAutoRefresh()
      this.setSessionInternal(null, 'SIGNED_OUT')
    }
  }

  async getUser(): Promise<AuthResponse<{ user: AuthUser | null }>> {
    if (!this.session) {
      return { data: { user: null }, error: null }
    }
    try {
      const { data } = await http.get('/auth/user', this.authHeaders())
      const user: AuthUser = data?.data?.user ?? data?.data ?? data?.user ?? data
      if (user?.id) {
        this.session = { ...this.session, user }
        this.persist(this.session)
      }
      return { data: { user: this.session.user }, error: null }
    }
    catch (error) {
      const authError = toAuthError(error)
      if (authError.status === 401) {
        this.setSessionInternal(null, 'SIGNED_OUT')
        return { data: { user: null }, error: null }
      }
      // Offline / transient failure: fall back to the cached user.
      return { data: { user: this.session.user }, error: null }
    }
  }

  async updateUser(attributes: { data?: AuthUserMetadata, email?: string, password?: string }): Promise<AuthResponse<{ user: AuthUser }>> {
    if (!this.session) {
      return { data: null, error: { message: '用户未登录' } }
    }
    try {
      const { data } = await http.put('/auth/user', attributes, this.authHeaders())
      const user: AuthUser = data?.data?.user ?? data?.data ?? data?.user ?? {
        ...this.session.user,
        user_metadata: { ...this.session.user.user_metadata, ...attributes.data },
      }
      this.setSessionInternal({ ...this.session, user }, 'USER_UPDATED')
      return { data: { user }, error: null }
    }
    catch (error) {
      return { data: null, error: toAuthError(error) }
    }
  }

  async refreshSession(): Promise<AuthResponse<{ session: AuthSession | null }>> {
    if (!this.session?.refresh_token) {
      return { data: { session: this.session }, error: null }
    }
    try {
      const { data } = await http.post('/auth/refresh', { refresh_token: this.session.refresh_token })
      const session = this.normalizeSession(data?.data ?? data)
      this.setSessionInternal(session, 'TOKEN_REFRESHED')
      return { data: { session }, error: null }
    }
    catch (error) {
      const authError = toAuthError(error)
      if (authError.status === 401) {
        this.setSessionInternal(null, 'SIGNED_OUT')
      }
      return { data: null, error: authError }
    }
  }

  get accessToken(): string | undefined {
    return this.session?.access_token
  }

  private authHeaders() {
    return this.session
      ? { headers: { Authorization: `Bearer ${this.session.access_token}` } }
      : {}
  }
}

export const auth = new AuthClient()
