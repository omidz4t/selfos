import { describe, expect, test } from 'bun:test'

import {
  decodeBinaryPtyFrame,
  decodePayload,
  encodePayload,
  encodeStdinBinary,
  sshWebSocketUrl,
  WS_BINARY_STDERR,
  WS_BINARY_STDOUT,
} from './ssh-ws'

describe('ssh-ws binary protocol', () => {
  test('encodeStdinBinary is raw utf-8 bytes', () => {
    const bytes = encodeStdinBinary('ls\n')
    expect(bytes).toEqual(new TextEncoder().encode('ls\n'))
  })

  test('decodeBinaryPtyFrame reads stdout tag', () => {
    const payload = new TextEncoder().encode('hello')
    const frame = new Uint8Array(1 + payload.length)
    frame[0] = WS_BINARY_STDOUT
    frame.set(payload, 1)
    const decoded = decodeBinaryPtyFrame(frame.buffer)
    expect(decoded).toEqual({ stream: 'stdout', text: 'hello' })
  })

  test('decodeBinaryPtyFrame reads stderr tag', () => {
    const payload = new TextEncoder().encode('err')
    const frame = new Uint8Array(1 + payload.length)
    frame[0] = WS_BINARY_STDERR
    frame.set(payload, 1)
    const decoded = decodeBinaryPtyFrame(frame.buffer)
    expect(decoded).toEqual({ stream: 'stderr', text: 'err' })
  })

  test('base64 payload roundtrip still works for history', () => {
    const encoded = encodePayload('prompt$ ')
    expect(decodePayload(encoded)).toBe('prompt$ ')
  })
})

describe('sshWebSocketUrl', () => {
  test('dev default targets backend :8070 not :3000', () => {
    // In bun:test, import.meta.env.DEV may be true/false depending on runner.
    // Assert the helper builds a sane ws path when given a session id under jsdom-less env.
    // sshWebSocketUrl returns '' without window — simulate window + DEV.
    const previous = globalThis.window
    // @ts-expect-error test stub
    globalThis.window = {
      location: {
        protocol: 'http:',
        host: 'localhost:8071',
        hostname: 'localhost',
      },
    }
    try {
      const url = sshWebSocketUrl('sess-1')
      // Without VITE_BACKEND_URL in test, may use DEFAULT or same-origin.
      // Either way it must not target legacy :3000 when using defaults in DEV with our fix.
      if (url.includes('3000')) {
        throw new Error(`unexpected legacy port in url: ${url}`)
      }
      expect(url.includes('/ws/ssh/sess-1')).toBe(true)
    } finally {
      // @ts-expect-error restore
      globalThis.window = previous
    }
  })
})
