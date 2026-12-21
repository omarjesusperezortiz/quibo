import { WS_BIND_HOST_LOOPBACK } from '../../runtime/rpc/server/runtime-rpc-pairing-types'
import type { ServeOptions } from './serve-options'
import {
  QUIBO_RUNTIME_BIND_HOST_ENV,
  resolveTailnetRuntimeBindHost
} from './tailnet-runtime-bind-host'

/** Undefined keeps the runtime's own choice: all interfaces for serve, loopback until pairing for the desktop. */
export function resolveServePinnedBindHost(input: {
  orcadSidecar: boolean
  serveOptions: Pick<ServeOptions, 'bind'> | null | undefined
  env?: NodeJS.ProcessEnv
}): string | undefined {
  // orcad reaches its browser sidecar only over the Unix socket / named pipe; keep its WS off the network (#31895).
  if (input.orcadSidecar) {
    return WS_BIND_HOST_LOOPBACK
  }
  if (input.serveOptions?.bind !== undefined) {
    return input.serveOptions.bind
  }
  const tailnet = resolveTailnetRuntimeBindHost(input.env?.[QUIBO_RUNTIME_BIND_HOST_ENV])
  if (tailnet.kind === 'pinned') {
    return tailnet.host
  }
  if (tailnet.kind === 'refused') {
    // Fail closed: an unusable value must never fall through to serve's all-interfaces default.
    console.error(`[runtime] ${tailnet.reason} Keeping the runtime on loopback.`)
    return WS_BIND_HOST_LOOPBACK
  }
  return undefined
}
