# Auth Flows Update — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Align Google OAuth login, passkey login, and passkey registration with the backend API spec in `docs/frontend-integration.md`.

**Architecture:** Remove dead OAuthCallbackView code; fix Google OAuth message handling to only accept `GOOGLE_AUTH_SUCCESS` from the backend origin; add OTP gate (send-otp → verify-otp → start) to passkey registration via a 3-step modal.

**Tech Stack:** Vue 3, TypeScript, Pinia, native fetch (no Axios), WebAuthn browser API, Tailwind CSS v4 (neo-brutalism design already in place)

---

## Task 1: Fix Google OAuth message handler in LoginView

**Files:**
- Modify: `src/views/LoginView.vue`

**Context:**
The backend posts `{ type: 'GOOGLE_AUTH_SUCCESS', accessToken, refreshToken, expiresIn }` from `http://localhost:8080` after OAuth. The current handler has dead branches.

**Step 1: Replace the `handleMessage` function**

Replace the entire `handleMessage` function body with:

```typescript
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
```

**Step 2: Verify the popup URL is correct**

Confirm `loginWithGoogle` still opens:
```
http://localhost:8080/oauth2/authorization/google
```
No change needed here.

**Step 3: Commit**

```bash
git add src/views/LoginView.vue
git commit -m "fix: align Google OAuth message handler with GOOGLE_AUTH_SUCCESS spec"
```

---

## Task 2: Remove OAuthCallbackView and its route

**Files:**
- Delete: `src/views/OAuthCallbackView.vue`
- Modify: `src/router/index.ts`

**Step 1: Delete the file**

```bash
rm src/views/OAuthCallbackView.vue
```

**Step 2: Remove the route from `src/router/index.ts`**

Remove this block:
```typescript
{
  path: '/oauth/callback',
  name: 'oauth-callback',
  component: () => import('@/views/OAuthCallbackView.vue'),
},
```

**Step 3: Verify dev server compiles without errors**

```bash
npm run dev
```
Expected: No TypeScript/import errors.

**Step 4: Commit**

```bash
git add src/router/index.ts
git commit -m "chore: remove OAuthCallbackView — backend uses direct postMessage"
```

---

## Task 3: Add sendOtp and verifyOtp to usePasskey composable

**Files:**
- Modify: `src/composables/usePasskey.ts`

**Context:**
The backend requires OTP verification before passkey registration:
1. `POST /api/v1/auth/passkey/register/send-otp` — no body, JWT in header, sends email
2. `POST /api/v1/auth/passkey/register/verify-otp` — `{ code }` → `{ otpToken }`
3. `POST /api/v1/auth/passkey/register/start` — `{ otpToken, displayName }` (was just `{ displayName }`)

**Step 1: Add `sendOtp` function inside `usePasskey`**

Add after the existing `authenticate` function:

```typescript
async function sendOtp(): Promise<boolean> {
  loading.value = true
  error.value = null
  try {
    await api.post('/api/v1/auth/passkey/register/send-otp')
    return true
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'Failed to send OTP'
    return false
  } finally {
    loading.value = false
  }
}
```

**Step 2: Add `verifyOtp` function**

```typescript
async function verifyOtp(code: string): Promise<string | null> {
  loading.value = true
  error.value = null
  try {
    const result = await api.post<{ otpToken: string }>(
      '/api/v1/auth/passkey/register/verify-otp',
      { code },
    )
    return result.otpToken
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'Invalid OTP code'
    return null
  } finally {
    loading.value = false
  }
}
```

**Step 3: Update `register` signature to accept `otpToken`**

Change:
```typescript
async function register(displayName: string): Promise<boolean> {
```
To:
```typescript
async function register(displayName: string, otpToken: string): Promise<boolean> {
```

And update the start request body:
```typescript
// Change from:
const start = await api.post<RegisterStartResponse>(
  '/api/v1/auth/passkey/register/start',
  { displayName },
)
// To:
const start = await api.post<RegisterStartResponse>(
  '/api/v1/auth/passkey/register/start',
  { otpToken, displayName },
)
```

**Step 4: Export the new functions**

Update the return statement:
```typescript
return { loading, error, authenticate, sendOtp, verifyOtp, register }
```

**Step 5: Commit**

```bash
git add src/composables/usePasskey.ts
git commit -m "feat: add sendOtp and verifyOtp to usePasskey, update register to require otpToken"
```

---

## Task 4: Rewrite register modal in DashboardView to 3-step flow

**Files:**
- Modify: `src/views/DashboardView.vue`

**Context:**
- **Step 1:** User enters display name → clicks "Send OTP" → OTP email sent → go to step 2
- **Step 2:** User enters 6-digit code → clicks "Verify" → otpToken received → WebAuthn fires automatically
- **Step 3:** WebAuthn browser prompt runs → on success, close modal + refresh list
- "Resend Code" link on step 2 re-triggers send-otp and stays on step 2 (resets code input)
- Error codes to surface: `OTP_INVALID`, `OTP_EXPIRED`, `OTP_MAX_ATTEMPTS` (force back to step 1), `OTP_SEND_LIMIT_EXCEEDED`

**Step 1: Add modal step state variables in `<script setup>`**

```typescript
const modalStep = ref<1 | 2>(1) // 1=name+send, 2=otp verify
const otpCode = ref('')
const resendDisabled = ref(false)
```

**Step 2: Add `sendOtpAndAdvance` handler**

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
  // re-enable after 30s to discourage hammering
  setTimeout(() => { resendDisabled.value = false }, 30_000)
}
```

**Step 3: Update `registerPasskey` to use OTP flow**

```typescript
async function registerPasskey() {
  const otpToken = await passkey.verifyOtp(otpCode.value.trim())
  if (!otpToken) {
    // Check if forced back to step 1 due to max attempts
    // ApiError code is accessible via instanceof check
    return
  }
  const ok = await passkey.register(newKeyName.value.trim() || 'My Device', otpToken)
  if (ok) {
    closeModal()
    await fetchCredentials()
  }
}
```

**Step 4: Handle OTP_MAX_ATTEMPTS — force back to step 1**

Import `ApiError` in DashboardView and add after `verifyOtp` call:

```typescript
import { api, ApiError } from '@/utils/api'

// In registerPasskey:
const otpToken = await passkey.verifyOtp(otpCode.value.trim())
if (!otpToken) {
  // If max attempts exceeded, go back to step 1
  if (passkey.error.value?.includes('OTP_MAX_ATTEMPTS') ||
      passkey.error.value?.includes('too many')) {
    modalStep.value = 1
    otpCode.value = ''
  }
  return
}
```

> **Note:** `ApiError` exposes `.code` — check `error.code === 'OTP_MAX_ATTEMPTS'` for accuracy. But since `usePasskey` catches and formats to string, matching the message is the pragmatic approach. Alternatively, expose the error code from `usePasskey` — but YAGNI for now.

**Step 5: Update `closeModal` to reset all new state**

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

**Step 6: Replace modal template with 3-step UI**

Replace the modal `<div>` content (inside the `v-if="showRegisterModal"` container) with:

```html
<div
  class="w-full max-w-sm border-3 border-white bg-surface p-8 flex flex-col gap-4"
  style="box-shadow: 6px 6px 0px #CCFF00"
>
  <div class="flex items-center justify-between">
    <h3 class="text-xl font-black text-white uppercase tracking-widest">Register Passkey</h3>
    <!-- Step dots -->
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

**Step 7: Verify in browser**
1. Click "+ Register New"
2. Step 1: Enter name, click "Send OTP" → step dots advance
3. Step 2: Enter code, click "Verify →" → WebAuthn browser prompt appears
4. Complete WebAuthn → modal closes → passkey appears in list

**Step 8: Commit**

```bash
git add src/views/DashboardView.vue
git commit -m "feat: implement 3-step OTP-gated passkey registration modal"
```

---

## Execution Handoff

Plan complete and saved to `docs/plans/2026-03-04-auth-flows-update.md`.

**Two execution options:**

**1. Subagent-Driven (this session)** — Fresh subagent per task, review between tasks, fast iteration

**2. Parallel Session (separate)** — Open new session with executing-plans, batch execution with checkpoints
