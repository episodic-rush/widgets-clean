import axios from 'axios'
import { API_BASE_URL } from '@/lib/api-config'
import { auth } from '@/api/auth'

export interface UploadResult {
  /** Path of the stored object, e.g. `widget-avatar/<userId>/avatar.png`. */
  fullPath: string
  /** Publicly reachable URL of the stored object. */
  url: string
}

export interface StorageError {
  message: string
}

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
})

/**
 * Build a public link for an object path returned by {@link uploadFile}.
 * The API serves uploaded files from `/storage/<path>` (multer/fs on the
 * server, S3 in production).
 */
export function getStorageLink(fullPath: string) {
  if (!fullPath) { return '' }
  if (/^https?:\/\//i.test(fullPath)) { return fullPath }
  return `${API_BASE_URL.replace(/\/+$/, '')}/storage/${fullPath.replace(/^\/+/, '')}`
}

/**
 * Upload a file to the app's own storage endpoint.
 */
export async function uploadFile(
  bucket: string,
  path: string,
  file: File,
  options: { upsert?: boolean, cacheControl?: string } = {},
): Promise<{ data: UploadResult | null, error: StorageError | null }> {
  const form = new FormData()
  form.append('file', file)
  form.append('bucket', bucket)
  form.append('path', path)
  if (options.upsert !== undefined) { form.append('upsert', String(options.upsert)) }
  if (options.cacheControl) { form.append('cacheControl', options.cacheControl) }

  try {
    const token = auth.accessToken
    const { data } = await http.post('/storage/upload', form, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    const payload = data?.data ?? data
    const fullPath: string = payload?.fullPath ?? `${bucket}/${path}`
    return {
      data: { fullPath, url: payload?.url ?? getStorageLink(fullPath) },
      error: null,
    }
  }
  catch (error) {
    const message = axios.isAxiosError(error)
      ? ((error.response?.data as any)?.message ?? error.message)
      : error instanceof Error ? error.message : String(error)
    return { data: null, error: { message } }
  }
}

export const StorageApi = { uploadFile, getStorageLink }
