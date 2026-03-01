import { useAuthStore } from '@/stores/auth'

const BASE_URL = 'http://localhost:8080'

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const authStore = useAuthStore()

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }
  if (authStore.accessToken) {
    headers['Authorization'] = `Bearer ${authStore.accessToken}`
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers })

  // 204 No Content — successful but no body
  if (res.status === 204) return undefined as T

  const envelope = await res.json()

  if (!envelope.success) {
    const code: string = envelope.error?.code ?? 'UNKNOWN_ERROR'
    const message: string = envelope.error?.message ?? 'An error occurred'

    if (code === 'TOKEN_EXPIRED' && retry) {
      const refreshed = await authStore.refresh()
      if (refreshed) return request<T>(path, options, false)
    }

    throw new ApiError(code, message)
  }

  return envelope.data as T
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}
