# Auth Flows Update — Design

**Date:** 2026-03-04

## Summary

Update three authentication flows to match the backend API spec documented in `docs/frontend-integration.md`.

---

## Flow 1: Google OAuth Login

**Current:** `LoginView.vue` handles two competing postMessage patterns — `{ type: 'oauth_success' }` from `OAuthCallbackView` and a direct `{ accessToken }` payload fallback.

**Target:** Backend sends `{ type: 'GOOGLE_AUTH_SUCCESS', accessToken, refreshToken, expiresIn }` via `postMessage` from `http://localhost:8080` (backend stays as popup host, no redirect to frontend).

**Changes:**
- Delete `src/views/OAuthCallbackView.vue`
- Remove `/oauth/callback` route from `src/router/index.ts`
- Rewrite `handleMessage` in `LoginView.vue`:
  - Accept only `event.origin === 'http://localhost:8080'`
  - Handle `type === 'GOOGLE_AUTH_SUCCESS'` → `authStore.setTokens()` → navigate to `/dashboard`
  - Handle `type === 'GOOGLE_AUTH_ERROR'` → set error message
  - Remove dead `oauth_success` and `data?.accessToken` fallback branches

---

## Flow 2: Passkey Login

No changes. `usePasskey.authenticate()` already matches the spec.

---

## Flow 3: Passkey Registration (OTP Gate)

**Current:** Modal calls `/register/start` directly, skipping the required OTP verification.

**Target:** Full 3-step modal with OTP gate per spec:

```
POST /register/send-otp          (no body, JWT required)
POST /register/verify-otp        { code: "123456" } → { otpToken }
POST /register/start             { otpToken, displayName } → WebAuthn options
navigator.credentials.create()
POST /register/finish            { sessionId, clientDataJSON, attestationObject, displayName }
```

**Modal UX (3 steps):**
- **Step 1:** Display name input + "Send OTP" button → sends email, advances to step 2
- **Step 2:** "Code sent to your email" + 6-digit code input + "Verify →" button + "Resend Code" link → on verify success, fires WebAuthn automatically
- **Step 3:** Implicit — WebAuthn browser prompt handles itself; on success close modal + refresh list

**Error handling per step:**
- Step 1 send-otp: `OTP_SEND_LIMIT_EXCEEDED` (429) — show rate limit message, disable resend
- Step 2 verify-otp: `OTP_INVALID` (400), `OTP_EXPIRED` (400) → show inline error; `OTP_MAX_ATTEMPTS` (429) → go back to step 1 with message "too many attempts, resend code"
- Resend: resets to step 1 input, re-sends OTP

**`usePasskey.ts` additions:**
- `sendOtp(): Promise<boolean>` — POST send-otp
- `verifyOtp(code: string): Promise<string | null>` — POST verify-otp, returns otpToken or null
- Update `register(displayName, otpToken)` signature — passes `{ otpToken, displayName }` to /register/start

---

## Files Changed

| File | Action |
|------|--------|
| `src/views/LoginView.vue` | Update `handleMessage` |
| `src/views/OAuthCallbackView.vue` | **Delete** |
| `src/router/index.ts` | Remove `/oauth/callback` route |
| `src/composables/usePasskey.ts` | Add `sendOtp`, `verifyOtp`; update `register` |
| `src/views/DashboardView.vue` | Rewrite register modal to multi-step |
