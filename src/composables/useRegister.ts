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
