import { BlockList, isIP } from 'node:net'
import {
  isLoopbackBindHost,
  resolveOrcadBindHost
} from '../../../shared/remote-runtime/orcad-lifecycle/orcad-bind-address'

export const QUIBO_RUNTIME_BIND_HOST_ENV = 'QUIBO_RUNTIME_BIND_HOST'

const TAILNET_ADDRESSES = new BlockList()
// 100.64.0.0/10 and fd7a:115c:a1e0::/48 are the ranges Tailscale assigns node addresses from.
TAILNET_ADDRESSES.addSubnet('100.64.0.0', 10, 'ipv4')
TAILNET_ADDRESSES.addSubnet('fd7a:115c:a1e0::', 48, 'ipv6')

const UNSPECIFIED_ADDRESSES = new BlockList()
UNSPECIFIED_ADDRESSES.addAddress('0.0.0.0', 'ipv4')
UNSPECIFIED_ADDRESSES.addAddress('::', 'ipv6')

export type TailnetRuntimeBindHostResult =
  | { kind: 'unset' }
  | { kind: 'pinned'; host: string }
  | { kind: 'refused'; reason: string }

/** Validates QUIBO_RUNTIME_BIND_HOST: a literal loopback or Tailscale address, never a wildcard. */
export function resolveTailnetRuntimeBindHost(
  raw: string | undefined
): TailnetRuntimeBindHostResult {
  if (raw === undefined || raw.trim() === '') {
    return { kind: 'unset' }
  }
  let host: string
  try {
    host = resolveOrcadBindHost(raw)
  } catch (error) {
    return {
      kind: 'refused',
      reason:
        error instanceof Error
          ? error.message.replace('--bind', QUIBO_RUNTIME_BIND_HOST_ENV)
          : String(error)
    }
  }
  const family = isIP(host) === 6 ? 'ipv6' : 'ipv4'
  if (UNSPECIFIED_ADDRESSES.check(host, family)) {
    return {
      kind: 'refused',
      reason: `${QUIBO_RUNTIME_BIND_HOST_ENV} refuses '${host}': it would expose the runtime on every interface. Use this machine's Tailscale IP (tailscale ip -4).`
    }
  }
  if (isLoopbackBindHost(host) || TAILNET_ADDRESSES.check(host, family)) {
    return { kind: 'pinned', host }
  }
  return {
    kind: 'refused',
    reason: `${QUIBO_RUNTIME_BIND_HOST_ENV} must be a Tailscale address (100.64.0.0/10 or fd7a:115c:a1e0::/48) or loopback (got '${host}').`
  }
}
