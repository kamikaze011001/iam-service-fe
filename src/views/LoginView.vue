<template>
  <div class="min-h-screen bg-[#0f0f0f] flex items-center justify-center p-6">
    <div
      class="w-full max-w-sm border-3 border-white bg-surface p-8 flex flex-col gap-6"
      style="box-shadow: 6px 6px 0px #CCFF00"
    >
      <!-- Header -->
      <div>
        <h1 class="text-3xl font-black text-white uppercase tracking-widest">IAM Service</h1>
        <div class="mt-2 h-1 w-full bg-accent"></div>
      </div>

      <!-- Error -->
      <ErrorBanner v-if="error" :message="error" @dismiss="error = null" />

      <!-- Google login button -->
      <button
        class="w-full border-3 border-white bg-surface text-white font-black uppercase tracking-widest py-4 px-6 flex items-center justify-center gap-3 transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
        style="box-shadow: 4px 4px 0px #ffffff"
        :disabled="loading"
        @click="loginWithGoogle"
      >
        <!-- Google G logo -->
        <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
        Login with Google
      </button>

      <!-- Passkey login button -->
      <button
        class="w-full border-3 border-accent bg-surface text-accent font-black uppercase tracking-widest py-4 px-6 flex items-center justify-center gap-3 transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
        style="box-shadow: 4px 4px 0px #CCFF00"
        :disabled="loading"
        @click="loginWithPasskey"
      >
        <!-- Lock/key icon -->
        <svg class="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M7 11V7a5 5 0 0110 0v4M5 11h14a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2v-7a2 2 0 012-2z"/>
          <circle cx="12" cy="16" r="1.5" fill="currentColor" stroke="none"/>
        </svg>
        {{ loading ? 'Waiting...' : 'Login with Passkey' }}
      </button>

      <p class="text-white/30 text-xs text-center uppercase tracking-wider">
        Secure · No password required
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePasskey } from '@/composables/usePasskey'
import { useAuthStore } from '@/stores/auth'
import ErrorBanner from '@/components/ErrorBanner.vue'

const router = useRouter()
const authStore = useAuthStore()
const { loading, error: passkeyError, authenticate } = usePasskey()
const error = ref<string | null>(null)

// Handle Google OAuth via popup + postMessage
// The backend OAuth callback must return an HTML page that calls:
//   window.opener.postMessage({ accessToken, refreshToken, expiresIn }, 'http://localhost:5173')
function handleMessage(event: MessageEvent) {
  // Accept from same origin (OAuthCallbackView) OR backend postMessage page
  if (event.origin !== window.location.origin && event.origin !== 'http://localhost:8080') return

  const data = event.data

  if (data?.type === 'oauth_success') {
    // Tokens already stored by OAuthCallbackView — just navigate
    router.push('/dashboard')
  } else if (data?.accessToken) {
    // Backend sends tokens directly via postMessage HTML page
    authStore.setTokens(data.accessToken, data.refreshToken, data.expiresIn)
    router.push('/dashboard')
  } else if (data?.error) {
    error.value = data.error.message ?? 'Google login failed'
  }
}

onMounted(() => window.addEventListener('message', handleMessage))
onUnmounted(() => window.removeEventListener('message', handleMessage))

function loginWithGoogle() {
  const popup = window.open(
    'http://localhost:8080/oauth2/authorization/google',
    'google-login',
    'width=500,height=600,left=400,top=100',
  )
  if (!popup) error.value = 'Popup blocked — please allow popups for this site'
}

async function loginWithPasskey() {
  error.value = null
  const ok = await authenticate()
  if (ok) {
    router.push('/dashboard')
  } else if (passkeyError.value) {
    error.value = passkeyError.value
  }
}
</script>
