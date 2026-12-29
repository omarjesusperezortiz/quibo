import { useEffect, useMemo, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import {
  QuiboPullRequestPreviewsSchema,
  type QuiboPreview
} from '../../../../shared/quibo/pull-request-previews'
import { MAX_PREVIEW_PULL_REQUESTS } from '../../../../shared/rpc-contract/quibo/control-room-params'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

const POLL_MS = 120_000
const FRESH_MS = 100_000

/** Shared, because several views build the same rows. */
const known = new Map<string, { askedAt: number; previews: readonly QuiboPreview[] }>()
const listeners = new Set<() => void>()

function read(urls: readonly string[]): void {
  const now = Date.now()
  const old = urls.filter((url) => now - (known.get(url)?.askedAt ?? 0) > FRESH_MS)
  for (let from = 0; from < old.length; from += MAX_PREVIEW_PULL_REQUESTS) {
    const prUrls = old.slice(from, from + MAX_PREVIEW_PULL_REQUESTS)
    for (const url of prUrls) {
      known.set(url, { askedAt: now, previews: known.get(url)?.previews ?? [] })
    }
    void callRuntimeRpc<unknown>(
      { kind: 'local' },
      'quibo.getPullRequestPreviews',
      { prUrls },
      {
        timeoutMs: 30_000,
        background: true
      }
    )
      .then((answer) => {
        for (const [url, previews] of Object.entries(
          QuiboPullRequestPreviewsSchema.parse(answer)
        )) {
          known.set(url, { askedAt: now, previews })
        }
        listeners.forEach((listener) => listener())
      })
      // An older Quibo cannot say; the rows then show what the engine knows.
      .catch(() => {})
  }
}

/** Where the given pull requests can be tried, by their address. */
export function usePullRequestPreviews(
  prUrls: readonly string[]
): ReadonlyMap<string, readonly QuiboPreview[]> {
  // A string, so rows built again for the same pull requests ask nothing.
  const wanted = [...new Set(prUrls)].sort().join(' ')
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!wanted) {
      return
    }
    const listener = (): void => setVersion((count) => count + 1)
    listeners.add(listener)
    const run = (): void => read(wanted.split(' '))
    run()
    const stop = installWindowVisibilityInterval({
      run,
      intervalMs: POLL_MS,
      slowWhileUnfocused: true
    })
    return () => {
      listeners.delete(listener)
      stop()
    }
  }, [wanted])
  return useMemo(
    () => new Map(wanted.split(' ').map((url) => [url, known.get(url)?.previews ?? []])),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `version` says that `known` changed.
    [wanted, version]
  )
}
