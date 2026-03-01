import { describe, it, expect } from 'vitest'
import { bufferToBase64url, base64urlToBuffer } from '../base64'

describe('bufferToBase64url', () => {
  it('converts ArrayBuffer to base64url string', () => {
    const input = new Uint8Array([72, 101, 108, 108, 111]).buffer // "Hello"
    expect(bufferToBase64url(input)).toBe('SGVsbG8')
  })

  it('uses - not + and _ not / and omits =', () => {
    const input = new Uint8Array([251, 255]).buffer
    const result = bufferToBase64url(input)
    expect(result).not.toContain('+')
    expect(result).not.toContain('/')
    expect(result).not.toContain('=')
  })
})

describe('base64urlToBuffer', () => {
  it('round-trips with bufferToBase64url', () => {
    const original = new Uint8Array([1, 2, 3, 4, 5, 255, 0, 128])
    const encoded = bufferToBase64url(original.buffer)
    const decoded = new Uint8Array(base64urlToBuffer(encoded))
    expect(Array.from(decoded)).toEqual(Array.from(original))
  })

  it('handles strings without padding', () => {
    const decoded = new TextDecoder().decode(base64urlToBuffer('SGVsbG8'))
    expect(decoded).toBe('Hello')
  })
})
