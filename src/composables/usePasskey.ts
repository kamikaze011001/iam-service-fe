import { ref } from 'vue'
import { api } from '@/utils/api'
import { bufferToBase64url, base64urlToBuffer } from '@/utils/base64'
import { useAuthStore } from '@/stores/auth'

interface TokenResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

interface AuthenticateStartResponse {
  sessionId: string
  rpId: string
  challenge: string
  timeout: number
  userVerification: string
}

interface RegisterStartResponse {
  sessionId: string
  rpId: string
  rpName: string
  userId: string
  userEmail: string
  userDisplayName: string
  challenge: string
  pubKeyCredParams: PublicKeyCredentialParameters[]
  timeout: number
  attestation: AttestationConveyancePreference
}

export function usePasskey() {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const authStore = useAuthStore()

  async function authenticate(): Promise<boolean> {
    loading.value = true
    error.value = null
    try {
      const start = await api.post<AuthenticateStartResponse>(
        '/api/v1/auth/passkey/authenticate/start',
      )

      const assertion = (await navigator.credentials.get({
        publicKey: {
          rpId: start.rpId,
          challenge: base64urlToBuffer(start.challenge),
          timeout: start.timeout,
          userVerification: start.userVerification as UserVerificationRequirement,
        },
      })) as PublicKeyCredential

      const resp = assertion.response as AuthenticatorAssertionResponse

      const tokens = await api.post<TokenResponse>('/api/v1/auth/passkey/authenticate/finish', {
        credentialId: bufferToBase64url(assertion.rawId),
        sessionId: start.sessionId,
        clientDataJSON: bufferToBase64url(resp.clientDataJSON),
        authenticatorData: bufferToBase64url(resp.authenticatorData),
        signature: bufferToBase64url(resp.signature),
        userHandle: resp.userHandle ? bufferToBase64url(resp.userHandle) : null,
      })

      authStore.setTokens(tokens.accessToken, tokens.refreshToken, tokens.expiresIn)
      return true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Passkey authentication failed'
      return false
    } finally {
      loading.value = false
    }
  }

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

  async function register(displayName: string, otpToken: string): Promise<boolean> {
    loading.value = true
    error.value = null
    try {
      const start = await api.post<RegisterStartResponse>(
        '/api/v1/auth/passkey/register/start',
        { otpToken, displayName },
      )

      const credential = (await navigator.credentials.create({
        publicKey: {
          rp: { id: start.rpId, name: start.rpName },
          user: {
            id: new TextEncoder().encode(start.userId),
            name: start.userEmail,
            displayName: start.userDisplayName ?? start.userEmail,
          },
          challenge: base64urlToBuffer(start.challenge),
          pubKeyCredParams: start.pubKeyCredParams,
          timeout: start.timeout,
          attestation: start.attestation,
          authenticatorSelection: { userVerification: 'preferred' },
        },
      })) as PublicKeyCredential

      const resp = credential.response as AuthenticatorAttestationResponse

      await api.post('/api/v1/auth/passkey/register/finish', {
        sessionId: start.sessionId,
        clientDataJSON: bufferToBase64url(resp.clientDataJSON),
        attestationObject: bufferToBase64url(resp.attestationObject),
        displayName,
      })

      return true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : 'Passkey registration failed'
      return false
    } finally {
      loading.value = false
    }
  }

  return { loading, error, authenticate, sendOtp, verifyOtp, register }
}
