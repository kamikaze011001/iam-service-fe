<template>
  <div class="min-h-screen bg-[#0f0f0f] flex items-center justify-center">
    <p class="text-white/40 text-sm uppercase tracking-wider font-mono">
      {{ error ?? 'Completing login...' }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const error = ref<string | null>(null)

onMounted(() => {
  const { accessToken, refreshToken, expiresIn } = route.query

  if (
    typeof accessToken !== 'string' ||
    typeof refreshToken !== 'string' ||
    typeof expiresIn !== 'string'
  ) {
    error.value = 'Login failed — missing callback parameters'
    return
  }

  authStore.setTokens(accessToken, refreshToken, Number(expiresIn))

  if (window.opener && !window.opener.closed) {
    // Running inside popup — signal the main window and close
    window.opener.postMessage({ type: 'oauth_success' }, window.location.origin)
    window.close()
  } else {
    // Full-page navigation (no opener) — go directly to dashboard
    router.replace('/dashboard')
  }
})
</script>
