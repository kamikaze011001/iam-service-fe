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
        :disabled="loading || reg.loading.value"
        @click="loginWithGoogle"
      >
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
        :disabled="loading || reg.loading.value"
        @click="loginWithPasskey"
      >
        <svg class="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M7 11V7a5 5 0 0110 0v4M5 11h14a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2v-7a2 2 0 012-2z"/>
          <circle cx="12" cy="16" r="1.5" fill="currentColor" stroke="none"/>
        </svg>
        {{ loading ? 'Waiting...' : 'Login with Passkey' }}
      </button>

      <div class="h-px bg-white/10"></div>

      <!-- Create account button -->
      <button
        class="w-full border-3 border-white/30 bg-surface text-white/50 font-black uppercase tracking-widest py-3 px-6 text-xs transition-all duration-100 hover:border-white hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
        :disabled="loading || reg.loading.value"
        @click="openRegisterModal"
      >
        + Create Account
      </button>

      <p class="text-white/30 text-xs text-center uppercase tracking-wider">
        Secure · No password required
      </p>
    </div>

    <!-- Create account modal -->
    <Transition name="fade">
      <div
        v-if="showRegisterModal"
        class="fixed inset-0 bg-black/80 flex items-center justify-center p-6 z-50"
        @click.self="closeRegisterModal"
      >
        <div
          class="w-full max-w-sm border-3 border-white bg-surface p-8 flex flex-col gap-4"
          style="box-shadow: 6px 6px 0px #CCFF00"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-xl font-black text-white uppercase tracking-widest">Create Account</h3>
            <div class="flex gap-1.5">
              <span
                v-for="s in 2"
                :key="s"
                class="w-2.5 h-2.5 rounded-full border-2"
                :class="s <= registerStep ? 'bg-accent border-accent' : 'bg-transparent border-white/30'"
              />
            </div>
          </div>

          <!-- Step 1: Email + display name -->
          <template v-if="registerStep === 1">
            <p class="text-white/40 text-xs uppercase tracking-wide">
              Enter your email to verify and register a passkey
            </p>
            <input
              v-model="registerEmail"
              type="email"
              placeholder="you@example.com"
              class="w-full border-3 border-white bg-[#0f0f0f] text-white font-mono px-4 py-3 placeholder:text-white/30 focus:outline-none focus:border-accent transition-colors"
              @keyup.enter="sendRegisterOtp"
            />
            <input
              v-model="registerKeyName"
              type="text"
              placeholder="Device name (e.g. My MacBook)"
              class="w-full border-3 border-white/30 bg-[#0f0f0f] text-white font-mono px-4 py-3 placeholder:text-white/20 focus:outline-none focus:border-white transition-colors"
              @keyup.enter="sendRegisterOtp"
            />
            <div class="flex gap-3">
              <button
                class="flex-1 border-3 border-accent text-accent font-black text-xs uppercase tracking-widest py-3 transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                style="box-shadow: 3px 3px 0px #CCFF00"
                :disabled="reg.loading.value || !registerEmail.trim()"
                @click="sendRegisterOtp"
              >
                {{ reg.loading.value ? 'Sending...' : 'Send OTP →' }}
              </button>
              <button
                class="border-3 border-white/30 text-white/30 font-black text-xs uppercase tracking-widest px-4 py-3 hover:border-white hover:text-white transition-colors"
                @click="closeRegisterModal"
              >
                Cancel
              </button>
            </div>
          </template>

          <!-- Step 2: OTP code -->
          <template v-else>
            <p class="text-white/40 text-xs uppercase tracking-wide">
              Check your email for a 6-digit code
            </p>
            <input
              v-model="registerOtpCode"
              type="text"
              inputmode="numeric"
              maxlength="6"
              placeholder="000000"
              class="w-full border-3 border-white bg-[#0f0f0f] text-white font-mono text-center text-2xl tracking-[0.5em] px-4 py-3 placeholder:text-white/30 focus:outline-none focus:border-accent transition-colors"
              @keyup.enter="verifyAndRegister"
            />
            <div class="flex gap-3">
              <button
                class="flex-1 border-3 border-accent text-accent font-black text-xs uppercase tracking-widest py-3 transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                style="box-shadow: 3px 3px 0px #CCFF00"
                :disabled="reg.loading.value || registerOtpCode.length !== 6"
                @click="verifyAndRegister"
              >
                {{ reg.loading.value ? 'Waiting...' : 'Verify →' }}
              </button>
              <button
                class="border-3 border-white/30 text-white/30 font-black text-xs uppercase tracking-widest px-4 py-3 hover:border-white hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                :disabled="registerResendDisabled || reg.loading.value"
                @click="resendRegisterOtp"
              >
                Resend
              </button>
            </div>
          </template>

          <ErrorBanner
            v-if="reg.error.value"
            :message="reg.error.value"
            @dismiss="reg.error.value = null"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePasskey } from '@/composables/usePasskey'
import { useRegister } from '@/composables/useRegister'
import { useAuthStore } from '@/stores/auth'
import ErrorBanner from '@/components/ErrorBanner.vue'

const router = useRouter()
const authStore = useAuthStore()
const { loading, error: passkeyError, authenticate } = usePasskey()
const reg = useRegister()

const error = ref<string | null>(null)

// Register modal state
const showRegisterModal = ref(false)
const registerStep = ref<1 | 2>(1)
const registerEmail = ref('')
const registerKeyName = ref('')
const registerOtpCode = ref('')
const registerResendDisabled = ref(false)

function handleMessage(event: MessageEvent) {
  if (event.origin !== 'http://localhost:8080') return

  const data = event.data

  if (data?.type === 'GOOGLE_AUTH_SUCCESS') {
    authStore.setTokens(data.accessToken, data.refreshToken, data.expiresIn)
    router.push('/dashboard')
  } else if (data?.type === 'GOOGLE_AUTH_ERROR') {
    error.value = data.message ?? 'Google login failed'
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

function openRegisterModal() {
  showRegisterModal.value = true
  registerStep.value = 1
  registerEmail.value = ''
  registerKeyName.value = ''
  registerOtpCode.value = ''
  reg.error.value = null
}

function closeRegisterModal() {
  showRegisterModal.value = false
  registerStep.value = 1
  registerEmail.value = ''
  registerKeyName.value = ''
  registerOtpCode.value = ''
  registerResendDisabled.value = false
  reg.error.value = null
}

async function sendRegisterOtp() {
  const ok = await reg.sendOtp(registerEmail.value.trim())
  if (ok) {
    registerStep.value = 2
    registerOtpCode.value = ''
  } else if (
    reg.error.value?.includes('EMAIL_ALREADY_REGISTERED') ||
    reg.error.value?.includes('already registered')
  ) {
    closeRegisterModal()
    error.value = 'Account already exists — login with Passkey or Google'
  }
}

async function resendRegisterOtp() {
  registerResendDisabled.value = true
  const ok = await reg.sendOtp(registerEmail.value.trim())
  if (ok) {
    registerOtpCode.value = ''
    reg.error.value = null
  }
  setTimeout(() => {
    registerResendDisabled.value = false
  }, 30_000)
}

async function verifyAndRegister() {
  const otpToken = await reg.verifyOtp(registerEmail.value.trim(), registerOtpCode.value.trim())
  if (!otpToken) {
    if (
      reg.error.value?.includes('OTP_MAX_ATTEMPTS') ||
      reg.error.value?.includes('too many')
    ) {
      registerStep.value = 1
      registerOtpCode.value = ''
    }
    return
  }
  const ok = await reg.register(otpToken, registerKeyName.value.trim() || undefined)
  if (ok) {
    closeRegisterModal()
    router.push('/dashboard')
  }
}
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
