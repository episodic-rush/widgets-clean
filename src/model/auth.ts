/**
 * Local auth model.
 *
 * These types mirror the shape the rest of the app (and `@widget-js/core`'s
 * `UserApi`) expects for a session/user, so the auth backend can be any
 * self-hosted service (passport-local + express-session running on ECS/Lambda).
 */

export interface AuthUserMetadata {
  nickname?: string
  avatar?: string
  [key: string]: any
}

export interface AuthUser {
  id: string
  email?: string
  phone?: string
  role?: string
  aud: string
  app_metadata: Record<string, any>
  user_metadata: AuthUserMetadata
  created_at: string
  updated_at?: string
  last_sign_in_at?: string
}

export interface AuthSession {
  access_token: string
  refresh_token: string
  token_type: 'bearer'
  /** Seconds until the access token expires. */
  expires_in: number
  /** Unix timestamp (seconds) at which the access token expires. */
  expires_at?: number
  user: AuthUser
}

export type AuthChangeEvent
  = | 'INITIAL_SESSION'
    | 'SIGNED_IN'
    | 'SIGNED_OUT'
    | 'TOKEN_REFRESHED'
    | 'USER_UPDATED'

export interface AuthError {
  message: string
  status?: number
}

export interface AuthResponse<T> {
  data: T | null
  error: AuthError | null
}

export interface SignInCredentials {
  username: string
  password: string
}
