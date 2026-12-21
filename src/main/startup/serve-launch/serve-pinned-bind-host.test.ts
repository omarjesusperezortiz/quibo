import { describe, expect, it, vi } from 'vitest'
import { resolveServePinnedBindHost } from './serve-pinned-bind-host'

const resolve = (value: string | undefined, bind?: string) =>
  resolveServePinnedBindHost({
    orcadSidecar: false,
    serveOptions: bind === undefined ? null : { bind },
    env: value === undefined ? {} : { QUIBO_RUNTIME_BIND_HOST: value }
  })

describe('QUIBO_RUNTIME_BIND_HOST', () => {
  it('pins only loopback or Tailscale addresses and fails closed to loopback otherwise', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(resolve(undefined)).toBeUndefined()
    expect(resolve('100.101.102.103')).toBe('100.101.102.103')
    expect(resolve('fd7a:115c:a1e0::1234')).toBe('fd7a:115c:a1e0::1234')
    expect(resolve('127.0.0.1')).toBe('127.0.0.1')
    for (const refused of ['0.0.0.0', '::', '192.168.1.20', '100.128.0.1', '8.8.8.8', 'mac-mini']) {
      expect(resolve(refused)).toBe('127.0.0.1')
    }
    expect(resolve('0.0.0.0', '100.64.0.9')).toBe('100.64.0.9')
  })
})
