import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '../auth'

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts unauthenticated', () => {
    const store = useAuthStore()
    expect(store.isAuthenticated).toBe(false)
    expect(store.accessToken).toBeNull()
  })

  it('isAuthenticated after setTokens', () => {
    const store = useAuthStore()
    store.setTokens('access-token', 'refresh-token', 900)
    expect(store.isAuthenticated).toBe(true)
    expect(store.accessToken).toBe('access-token')
  })

  it('isAuthenticated is false after clearTokens', () => {
    const store = useAuthStore()
    store.setTokens('access-token', 'refresh-token', 900)
    store.clearTokens()
    expect(store.isAuthenticated).toBe(false)
    expect(store.accessToken).toBeNull()
  })

  it('isAuthenticated is false when expiresIn is negative (expired)', () => {
    const store = useAuthStore()
    store.setTokens('access-token', 'refresh-token', -1)
    expect(store.isAuthenticated).toBe(false)
  })
})
