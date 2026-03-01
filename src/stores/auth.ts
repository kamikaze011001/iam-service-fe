import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null)
  const refreshToken = ref<string | null>(null)
  const expiresAt = ref<number | null>(null)

  const isAuthenticated = computed(
    () => !!accessToken.value && Date.now() < (expiresAt.value ?? 0),
  )

  function setTokens(access: string, refresh: string, expiresIn: number) {
    accessToken.value = access
    refreshToken.value = refresh
    expiresAt.value = Date.now() + expiresIn * 1000
  }

  function clearTokens() {
    accessToken.value = null
    refreshToken.value = null
    expiresAt.value = null
  }

  async function refresh(): Promise<boolean> {
    if (!refreshToken.value) return false
    try {
      const res = await fetch('http://localhost:8080/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refreshToken.value }),
      })
      const envelope = await res.json()
      if (!envelope.success) { clearTokens(); return false }
      setTokens(envelope.data.accessToken, envelope.data.refreshToken, envelope.data.expiresIn)
      return true
    } catch {
      clearTokens()
      return false
    }
  }

  return { accessToken, refreshToken, expiresAt, isAuthenticated, setTokens, clearTokens, refresh }
})
