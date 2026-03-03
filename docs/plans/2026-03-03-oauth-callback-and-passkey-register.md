# OAuth Callback Fix & Passkey Register Integration Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix Google OAuth login so it redirects to `/dashboard` after success, and verify the passkey registration flow works end-to-end.

**Architecture:** The backend OAuth2 success handler redirects the popup window to a frontend URL (e.g. `http://localhost:5173/oauth/callback?accessToken=...&refreshToken=...&expiresIn=...`) instead of sending a `window.opener.postMessage(...)`. The frontend currently has no `/oauth/callback` route, so the router falls back to `/login` and the token is visible in the URL bar but never consumed. Fix: add an `OAuthCallbackView` that reads the query params, stores the tokens, and signals the opener; update `LoginView` to react to that signal.

The passkey register flow (`usePasskey.register()` + modal in `DashboardView`) is **already implemented** and matches the Swagger spec — it will work automatically once the auth token is available post-login.

**Tech Stack:** Vue 3, TypeScript, Pinia, Vue Router 5, Vite

---

## Context: What We Know From Swagger & Source

**Backend passkey endpoints (all match existing `usePasskey.ts`):**
- `POST /api/v1/auth/passkey/register/start` → `{ displayName? }`
- `POST /api/v1/auth/passkey/register/finish` → `{ sessionId, clientDataJSON, attestationObject, displayName? }`
- `GET /api/v1/auth/passkey/credentials`
- `DELETE /api/v1/auth/passkey/credentials/{id}`

**Bug root cause:** `LoginView.vue:71` — `handleMessage` accepts only `event.origin === 'http://localhost:8080'`. But after OAuth, the popup navigates to a **frontend** URL (same origin `http://localhost:5173`). Any postMessage from the callback page would have origin `http://localhost:5173` and be silently rejected.

---

## Task 1: Discover the exact OAuth callback URL

**Purpose:** Confirm the exact path and query param names the backend uses when redirecting after OAuth. This determines the route name and param parsing.

**Files:** None (investigation only)

**Step 1: Start the dev server**

```bash
npm run dev
```

**Step 2: Open the app, click "Login with Google", watch the popup URL bar**

After Google OAuth completes, the popup should land on a URL like:
```
http://localhost:5173/oauth/callback?accessToken=eyJ...&refreshToken=eyJ...&expiresIn=3600
```
or possibly:
```
http://localhost:5173/?accessToken=eyJ...&refreshToken=...
```

Note the **exact path** and **exact query param names** (`accessToken`, `access_token`, `token`, etc.).

> **If the popup shows raw JSON** (not a Vue page), the backend is returning JSON directly. In that case skip to the note at the end of this plan.

**Expected result:** URL path = `/oauth/callback` (or similar), params = `accessToken`, `refreshToken`, `expiresIn`

---

## Task 2: Add `/oauth/callback` route to the router

**Files:**
- Modify: `src/router/index.ts`

**Step 1: Add the route**

Open `src/router/index.ts`. After the `/dashboard` route, add:

```ts
{
  path: '/oauth/callback',
  name: 'oauth-callback',
  component: () => import('@/views/OAuthCallbackView.vue'),
},
```

The full routes array becomes:

```ts
routes: [
  { path: '/', redirect: '/dashboard' },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
  },
  {
    path: '/oauth/callback',
    name: 'oauth-callback',
    component: () => import('@/views/OAuthCallbackView.vue'),
  },
],
```

> If Task 1 revealed a different path (e.g. `/oauth2/redirect`), use that path instead.

**Step 2: Verify the navigation guard doesn't block this route**

The existing guard in `src/router/index.ts`:
```ts
router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.name === 'dashboard' && !auth.isAuthenticated) return { name: 'login' }
  if (to.name === 'login' && auth.isAuthenticated) return { name: 'dashboard' }
})
```
The `oauth-callback` route is not named `dashboard` or `login`, so it passes through the guard freely. No change needed here.

**Step 3: No test needed for router config — covered by Task 4 manual smoke test**

**Step 4: Commit**

```bash
git add src/router/index.ts
git commit -m "feat: add /oauth/callback route for Google OAuth token handoff"
```

---

## Task 3: Create `OAuthCallbackView.vue`

**Files:**
- Create: `src/views/OAuthCallbackView.vue`

**Purpose:** This page is loaded inside the popup after the backend redirects with tokens in query params. It:
1. Reads `accessToken`, `refreshToken`, `expiresIn` from the URL
2. Stores them in the Pinia auth store
3. If running as a popup (`window.opener` exists): sends `{ type: 'oauth_success' }` to the opener then closes itself
4. If running as a full-page navigation (no opener): goes directly to `/dashboard`

**Step 1: Write the view**

Create `src/views/OAuthCallbackView.vue`:

```vue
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
```

**Step 2: Check TypeScript compiles**

```bash
npm run type-check
```

Expected: no errors.

**Step 3: Commit**

```bash
git add src/views/OAuthCallbackView.vue
git commit -m "feat: add OAuthCallbackView to handle token handoff from backend redirect"
```

---

## Task 4: Update `LoginView.vue` — fix the message handler

**Files:**
- Modify: `src/views/LoginView.vue`

**Problem:** The current origin check only accepts messages from `'http://localhost:8080'` (the backend). The new `OAuthCallbackView` runs on `http://localhost:5173` (same origin as `LoginView`), so its postMessage is rejected.

**Step 1: Update the `handleMessage` function**

Current code at `src/views/LoginView.vue:70-79`:

```ts
function handleMessage(event: MessageEvent) {
  if (event.origin !== 'http://localhost:8080') return
  const data = event.data
  if (data?.accessToken) {
    authStore.setTokens(data.accessToken, data.refreshToken, data.expiresIn)
    router.push('/dashboard')
  } else if (data?.error) {
    error.value = data.error.message ?? 'Google login failed'
  }
}
```

Replace with:

```ts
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
```

**Step 2: Run type-check**

```bash
npm run type-check
```

Expected: no errors.

**Step 3: Commit**

```bash
git add src/views/LoginView.vue
git commit -m "fix: accept same-origin postMessage from OAuthCallbackView in login handler"
```

---

## Task 5: Smoke test — full OAuth + passkey register flow

**No code changes.** This task validates everything works end-to-end.

**Step 1: Start dev server**

```bash
npm run dev
```

**Step 2: Test Google OAuth login**

1. Open `http://localhost:5173`
2. Click "Login with Google"
3. Complete Google OAuth in the popup
4. **Expected:** Popup closes automatically, main window navigates to `/dashboard`
5. **Expected:** Dashboard shows "Security Keys" with the passkey list (empty or existing)

**Step 3: Test passkey registration**

1. On the dashboard, click "+ Register New"
2. Enter a display name (e.g. "My Laptop")
3. Click "Register" — browser prompts for biometric/PIN
4. Complete the authenticator prompt
5. **Expected:** Modal closes, new passkey card appears in the list

**Step 4: Test passkey login (optional)**

1. Logout
2. Click "Login with Passkey"
3. Complete the authenticator prompt
4. **Expected:** Redirected to `/dashboard`

**Step 5: Commit (no code change needed — this is verification only)**

---

## Edge Cases & Notes

### If the popup shows raw JSON instead of a Vue page (Task 1 result)
The backend is returning a JSON response body rather than an HTTP redirect. In this case:
- `OAuthCallbackView` will never load
- The fix is backend-side: the OAuth success handler must issue an HTTP 302 redirect to `http://localhost:5173/oauth/callback?accessToken=...`
- Frontend code in Tasks 2–4 is still correct and ready for when the backend is updated

### If the backend uses different query param names
The Swagger `TokenResponse` schema uses `accessToken`, `refreshToken`, `expiresIn`. If the backend's redirect uses different names (e.g. `access_token`), update the destructuring in `OAuthCallbackView.vue:onMounted` to match.

### Why `window.location.origin` instead of hardcoded `'http://localhost:5173'`
`window.location.origin` works correctly in both dev (`localhost:5173`) and production (actual domain), avoiding a hardcoded URL that would need updating on deploy.
