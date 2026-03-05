<template>
  <div class="min-h-screen bg-[#0f0f0f] flex flex-col">

    <!-- Navbar -->
    <nav
      class="border-b-3 border-white bg-surface px-6 py-4 flex items-center justify-between sticky top-0 z-40"
      style="box-shadow: 0 4px 0px #CCFF00"
    >
      <h1 class="text-xl font-black text-white uppercase tracking-widest">IAM Service</h1>
      <button
        class="border-3 border-white text-white font-black text-xs uppercase tracking-widest px-4 py-2 transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-danger hover:text-danger"
        style="box-shadow: 3px 3px 0px #ffffff"
        @click="logout"
      >
        Logout
      </button>
    </nav>

    <!-- Main -->
    <main class="flex-1 p-6 max-w-2xl mx-auto w-full">

      <!-- Section header -->
      <div class="flex items-center justify-between mb-6">
        <div>
          <h2 class="text-2xl font-black text-white uppercase tracking-widest">Security Keys</h2>
          <div class="mt-1 h-1 w-full bg-accent"></div>
        </div>
        <button
          class="border-3 border-accent text-accent font-black text-xs uppercase tracking-widest px-4 py-2 transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50"
          style="box-shadow: 3px 3px 0px #CCFF00"
          :disabled="passkey.loading.value"
          @click="showRegisterModal = true"
        >
          + Register New
        </button>
      </div>

      <!-- Page-level error -->
      <ErrorBanner v-if="error" :message="error" class="mb-4" @dismiss="error = null" />

      <!-- Loading -->
      <div v-if="loadingKeys" class="text-white/40 text-sm uppercase tracking-wide text-center py-16">
        Loading...
      </div>

      <!-- Empty state -->
      <div
        v-else-if="credentials.length === 0"
        class="border-3 border-white/20 p-10 text-center"
      >
        <p class="text-white/40 font-black uppercase tracking-widest text-sm">No passkeys registered</p>
        <p class="text-white/20 text-xs mt-2 uppercase tracking-wide">
          Register a passkey to enable passwordless login
        </p>
      </div>

      <!-- Passkey list -->
      <div v-else class="flex flex-col gap-3">
        <PasskeyCard
          v-for="cred in credentials"
          :key="cred.id"
          v-bind="cred"
          @delete="deleteCredential"
        />
      </div>
    </main>

    <!-- Register passkey modal -->
    <Transition name="fade">
      <div
        v-if="showRegisterModal"
        class="fixed inset-0 bg-black/80 flex items-center justify-center p-6 z-50"
        @click.self="closeModal"
      >
        <div
          class="w-full max-w-sm border-3 border-white bg-surface p-8 flex flex-col gap-4"
          style="box-shadow: 6px 6px 0px #CCFF00"
        >
          <div class="flex items-center justify-between">
            <h3 class="text-xl font-black text-white uppercase tracking-widest">Add Passkey</h3>
            <div class="flex gap-1.5">
              <span
                v-for="s in 2"
                :key="s"
                class="w-2.5 h-2.5 rounded-full border-2"
                :class="s <= modalStep ? 'bg-accent border-accent' : 'bg-transparent border-white/30'"
              />
            </div>
          </div>

          <!-- Step 1: Display name + Send OTP -->
          <template v-if="modalStep === 1">
            <p class="text-white/40 text-xs uppercase tracking-wide">
              Name your device, then verify your email
            </p>
            <input
              v-model="newKeyName"
              type="text"
              placeholder="Display name (e.g. My MacBook)"
              class="w-full border-3 border-white bg-[#0f0f0f] text-white font-mono px-4 py-3 placeholder:text-white/30 focus:outline-none focus:border-accent transition-colors"
              @keyup.enter="sendOtpAndAdvance"
            />
            <div class="flex gap-3">
              <button
                class="flex-1 border-3 border-accent text-accent font-black text-xs uppercase tracking-widest py-3 transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                style="box-shadow: 3px 3px 0px #CCFF00"
                :disabled="passkey.loading.value"
                @click="sendOtpAndAdvance"
              >
                {{ passkey.loading.value ? 'Sending...' : 'Send OTP →' }}
              </button>
              <button
                class="border-3 border-white/30 text-white/30 font-black text-xs uppercase tracking-widest px-4 py-3 hover:border-white hover:text-white transition-colors"
                @click="closeModal"
              >
                Cancel
              </button>
            </div>
          </template>

          <!-- Step 2: OTP code + Verify -->
          <template v-else>
            <p class="text-white/40 text-xs uppercase tracking-wide">
              Check your email for a 6-digit code
            </p>
            <input
              v-model="otpCode"
              type="text"
              inputmode="numeric"
              maxlength="6"
              placeholder="000000"
              class="w-full border-3 border-white bg-[#0f0f0f] text-white font-mono text-center text-2xl tracking-[0.5em] px-4 py-3 placeholder:text-white/30 focus:outline-none focus:border-accent transition-colors"
              @keyup.enter="registerPasskey"
            />
            <div class="flex gap-3">
              <button
                class="flex-1 border-3 border-accent text-accent font-black text-xs uppercase tracking-widest py-3 transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                style="box-shadow: 3px 3px 0px #CCFF00"
                :disabled="passkey.loading.value || otpCode.length !== 6"
                @click="registerPasskey"
              >
                {{ passkey.loading.value ? 'Waiting...' : 'Verify →' }}
              </button>
              <button
                class="border-3 border-white/30 text-white/30 font-black text-xs uppercase tracking-widest px-4 py-3 hover:border-white hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                :disabled="resendDisabled || passkey.loading.value"
                @click="resendOtp"
              >
                Resend
              </button>
            </div>
          </template>

          <ErrorBanner
            v-if="passkey.error.value"
            :message="passkey.error.value"
            @dismiss="passkey.error.value = null"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { usePasskey } from '@/composables/usePasskey'
import { api } from '@/utils/api'
import PasskeyCard from '@/components/PasskeyCard.vue'
import ErrorBanner from '@/components/ErrorBanner.vue'

interface Credential {
  id: string
  credentialId: string
  displayName: string
  createdAt: string
  lastUsedAt: string | null
}

const router = useRouter()
const authStore = useAuthStore()
const passkey = usePasskey()

const credentials = ref<Credential[]>([])
const loadingKeys = ref(false)
const error = ref<string | null>(null)
const showRegisterModal = ref(false)
const newKeyName = ref('')
const modalStep = ref<1 | 2>(1)
const otpCode = ref('')
const resendDisabled = ref(false)

onMounted(fetchCredentials)

async function fetchCredentials() {
  loadingKeys.value = true
  error.value = null
  try {
    credentials.value = await api.get<Credential[]>('/api/v1/auth/passkey/credentials')
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'Failed to load credentials'
  } finally {
    loadingKeys.value = false
  }
}

async function deleteCredential(id: string) {
  error.value = null
  try {
    await api.delete(`/api/v1/auth/passkey/credentials/${id}`)
    credentials.value = credentials.value.filter((c) => c.id !== id)
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'Failed to delete credential'
  }
}

async function sendOtpAndAdvance() {
  const ok = await passkey.sendOtp()
  if (ok) {
    modalStep.value = 2
    otpCode.value = ''
  }
}

async function resendOtp() {
  resendDisabled.value = true
  const ok = await passkey.sendOtp()
  if (ok) {
    otpCode.value = ''
    passkey.error.value = null
  }
  setTimeout(() => { resendDisabled.value = false }, 30_000)
}

async function registerPasskey() {
  const otpToken = await passkey.verifyOtp(otpCode.value.trim())
  if (!otpToken) {
    if (passkey.error.value?.includes('OTP_MAX_ATTEMPTS') ||
        passkey.error.value?.includes('too many')) {
      modalStep.value = 1
      otpCode.value = ''
    }
    return
  }
  const ok = await passkey.register(newKeyName.value.trim() || 'My Device', otpToken)
  if (ok) {
    closeModal()
    await fetchCredentials()
  }
}

function closeModal() {
  showRegisterModal.value = false
  newKeyName.value = ''
  modalStep.value = 1
  otpCode.value = ''
  resendDisabled.value = false
  passkey.error.value = null
}

async function logout() {
  try {
    await api.post('/api/v1/auth/logout', { refreshToken: authStore.refreshToken })
  } finally {
    authStore.clearTokens()
    router.push('/login')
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
