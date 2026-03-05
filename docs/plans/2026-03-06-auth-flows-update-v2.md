# Auth Flows Update v2 — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add public email-based passkey self-registration (Section 2E) to LoginView, and implement the 3-step OTP-gated add-passkey modal in DashboardView (Section 2C).

**Architecture:** Two separate registration flows now exist. Section 2E (`/api/v1/auth/register/…`) is fully public — no JWT, creates a new user account, issues tokens on finish. Section 2C (`/api/v1/auth/passkey/register/…`) is authenticated — requires JWT, adds a passkey to an existing account. A new `useRegister` composable handles Section 2E. The existing `usePasskey` composable (already has `sendOtp`/`verifyOtp`/`register`) handles Section 2C in the dashboard.

**Tech Stack:** Vue 3, TypeScript, Pinia, native fetch via `api` util, WebAuthn browser API, Tailwind CSS v4 (neo-brutalism)

**Previous work already committed:**
- Task 1 ✅ Google OAuth message handler fixed (`LoginView.vue`)
- Task 2 ✅ `OAuthCallbackView` removed
- Task 3 ✅ `sendOtp`/`verifyOtp` added to `usePasskey` (Section 2C, authenticated)

---

## Task 4: Create `useRegister` composable (Section 2E — public self-registration)

**Files:**
- Create: `src/composables/useRegister.ts`

**Context:**
Section 2E endpoints — all public (no JWT):
1. `POST /api/v1/auth/register/send-otp` — body: `{ email }` → 202
2. `POST /api/v1/auth/register/verify-otp` — body: `{ email, code }` → `{ otpToken }`
3. `POST /api/v1/auth/register/passkey/start` — body: `{ otpToken, displayName? }` → WebAuthn options (includes `email` field, not `userId`)
4. `POST /api/v1/auth/register/passkey/finish` — body: `{ sessionId, clientDataJSON, attestationObject, displayName? }` → `{ accessToken, refreshToken, expiresIn }`

**Step 1: Create the composable**

```typescript
import { ref } from 'vue'
import { api } from '@/utils/api'
import { bufferToBase64url, base64urlToBuffer } from '@/utils/base64'
import { useAuthStore } from '@/stores/auth'

interface RegisterStartResponse {
  sessionId: string
  rpId: string
  rpName: string
  email: string
  challenge: string
  pubKeyCredParams: PublicKeyCredentialParameters[]
  timeout: number
  attestation: AttestationConveyancePreference
}

interface TokenResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

export function useRegister() {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const authStore = useAuthStore()

  async function sendOtp(email: string): Promise<boolean> {
    loading.value = true
    error.value = null
    try {
      await api.post('/api/v1/auth/register/send-otp', { email })
      return true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Failed to send OTP'
      return false
    } finally {
      loading.value = false
    }
  }

  async function verifyOtp(email: string, code: string): Promise<string | null> {
    loading.value = true
    error.value = null
    try {
      const result = await api.post<{ otpToken: string }>(
        '/api/v1/auth/register/verify-otp',
        { email, code },
      )
      return result.otpToken
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Invalid OTP code'
      return null
    } finally {
      loading.value = false
    }
  }

  async function register(otpToken: string, displayName?: string): Promise<boolean> {
    loading.value = true
    error.value = null
    try {
      const start = await api.post<RegisterStartResponse>(
        '/api/v1/auth/register/passkey/start',
        { otpToken, displayName },
      )

      const credential = (await navigator.credentials.create({
        publicKey: {
          rp: { id: start.rpId, name: start.rpName },
          user: {
            id: new TextEncoder().encode(start.email),
            name: start.email,
            displayName: displayName ?? start.email,
          },
          challenge: base64urlToBuffer(start.challenge),
          pubKeyCredParams: start.pubKeyCredParams,
          timeout: start.timeout,
          attestation: start.attestation,
          authenticatorSelection: { userVerification: 'preferred' },
        },
      })) as PublicKeyCredential

      const resp = credential.response as AuthenticatorAttestationResponse

      const tokens = await api.post<TokenResponse>('/api/v1/auth/register/passkey/finish', {
        sessionId: start.sessionId,
        clientDataJSON: bufferToBase64url(resp.clientDataJSON),
        attestationObject: bufferToBase64url(resp.attestationObject),
        displayName,
      })

      authStore.setTokens(tokens.accessToken, tokens.refreshToken, tokens.expiresIn)
      return true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Passkey registration failed'
      return false
    } finally {
      loading.value = false
    }
  }

  return { loading, error, sendOtp, verifyOtp, register }
}
```

**Step 2: Type-check**

```bash
npm run type-check
```
Expected: no errors.

**Step 3: Commit**

```bash
git add src/composables/useRegister.ts
git commit -m "feat: add useRegister composable for public email+passkey self-registration"
```

---

## Task 5: Add "Create Account" modal to LoginView (Section 2E)

**Files:**
- Modify: `src/views/LoginView.vue`

**Context:**
The modal has 2 steps:
- **Step 1:** Email input + display name input → "Send OTP →" button
- **Step 2:** 6-digit OTP input → "Verify →" button (calls verifyOtp then register automatically)

Error handling:
- `EMAIL_ALREADY_REGISTERED` on send-otp → close modal, show `"Account already exists — login with Passkey or Google"`
- `OTP_MAX_ATTEMPTS` on verify-otp → force back to step 1
- Any other error → show in ErrorBanner inside modal

**Step 1: Add imports and state in `<script setup>`**

Add after the existing imports:
```typescript
import { useRegister } from '@/composables/useRegister'
```

Add after existing refs:
```typescript
const reg = useRegister()

// Register modal state
const showRegisterModal = ref(false)
const registerStep = ref<1 | 2>(1)
const registerEmail = ref('')
const registerKeyName = ref('')
const registerOtpCode = ref('')
const registerResendDisabled = ref(false)
```

**Step 2: Add modal handlers**

Add after `loginWithPasskey`:
```typescript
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
  } else if (reg.error.value?.includes('EMAIL_ALREADY_REGISTERED') ||
             reg.error.value?.includes('already registered')) {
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
  setTimeout(() => { registerResendDisabled.value = false }, 30_000)
}

async function verifyAndRegister() {
  const otpToken = await reg.verifyOtp(registerEmail.value.trim(), registerOtpCode.value.trim())
  if (!otpToken) {
    if (reg.error.value?.includes('OTP_MAX_ATTEMPTS') ||
        reg.error.value?.includes('too many')) {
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
```

**Step 3: Add "Create Account" button to template**

After the passkey login button and before the `<p>` footer, add a divider and register button:
```html
<div class="h-px bg-white/10"></div>

<button
  class="w-full border-3 border-white/30 bg-surface text-white/50 font-black uppercase tracking-widest py-3 px-6 text-xs transition-all duration-100 hover:border-white hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
  :disabled="loading || reg.loading.value"
  @click="openRegisterModal"
>
  + Create Account
</button>
```

**Step 4: Add the register modal to template**

After the closing `</div>` of the main card (before closing `</div>` of the root), add:
```html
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
```

Also add the `<style scoped>` fade transition if not already present:
```html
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
```

**Step 5: Type-check**

```bash
npm run type-check
```
Expected: no errors.

**Step 6: Commit**

```bash
git add src/views/LoginView.vue
git commit -m "feat: add Create Account modal to LoginView with email+OTP+passkey flow"
```

---

## Task 6: Rewrite DashboardView register modal to 3-step OTP flow (Section 2C)

**Files:**
- Modify: `src/views/DashboardView.vue`

**Context:**
Uses existing `usePasskey` composable (already has `sendOtp`/`verifyOtp`/`register`).
- Section 2C flow: `sendOtp()` (no email, uses JWT identity) → `verifyOtp(code)` → `register(displayName, otpToken)` → passkey added → refresh list.
- 2-step modal: Step 1 = display name + "Send OTP", Step 2 = OTP code + "Verify".

**Step 1: Add modal step state in `<script setup>`**

After `const newKeyName = ref('')`:
```typescript
const modalStep = ref<1 | 2>(1)
const otpCode = ref('')
const resendDisabled = ref(false)
```

**Step 2: Add `sendOtpAndAdvance` and `resendOtp` handlers**

Replace existing `registerPasskey` function and add new handlers:
```typescript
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
```

**Step 3: Update `closeModal` to reset all new state**

Replace existing `closeModal`:
```typescript
function closeModal() {
  showRegisterModal.value = false
  newKeyName.value = ''
  modalStep.value = 1
  otpCode.value = ''
  resendDisabled.value = false
  passkey.error.value = null
}
```

**Step 4: Replace modal template content**

Replace the inner `<div>` content inside the `v-if="showRegisterModal"` overlay with:
```html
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
```

**Step 5: Type-check**

```bash
npm run type-check
```
Expected: no errors (TS2554 for `register` with 1 arg should be gone now that we pass 2 args).

**Step 6: Commit**

```bash
git add src/views/DashboardView.vue
git commit -m "feat: implement 3-step OTP-gated add-passkey modal in DashboardView"
```

---

## Execution Handoff

Plan saved to `docs/plans/2026-03-06-auth-flows-update-v2.md`.
