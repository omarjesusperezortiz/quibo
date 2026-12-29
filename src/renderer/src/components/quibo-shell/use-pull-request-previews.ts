import { useEffect, useSyncExternalStore } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import {
  QuiboPullRequestPreviewsSchema,
  type QuiboPreview,
  type QuiboPullRequestPreviews
} from '../../../../shared/quibo/pull-request-previews'
import { MAX_PREVIEW_PULL_REQUESTS } from '../../../../shared/rpc-contract/quibo/control-room-params'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

const POLL_MS = 120_000
const FRESH_MS = 100_000

type Previews = ReadonlyMap<string, readonly QuiboPreview[]>

/** Shared, because several views build the same rows. Replaced only when an answer differs. */
let known: Previews = new Map()
const askedAt = new Map<string, number>()
const listeners = new Set<() => void>()

function learn(answer: QuiboPullRequestPreviews): void {
  const news = Object.entries(answer).filter(
    ([url, previews]) => JSON.stringify(known.get(url)) !== JSON.stringify(previews)
  )
  if (news.length > 0) {
    known = new Map([...known, ...news])
    listeners.forEach((listener) => listener())
  }
}

function read(urls: readonly string[]): void {
  const now = Date.now()
  const old = urls.filter((url) => now - (askedAt.get(url) ?? 0) > FRESH_MS)
  for (let from = 0; from < old.length; from += MAX_PREVIEW_PULL_REQUESTS) {
    const prUrls = old.slice(from, from + MAX_PREVIEW_PULL_REQUESTS)
    prUrls.forEach((url) => askedAt.set(url, now))
    void callRuntimeRpc<unknown>(
      { kind: 'local' },
      'quibo.getPullRequestPreviews',
      { prUrls },
      { timeoutMs: 30_000, background: true }
    )
      .then((answer) => learn(QuiboPullRequestPreviewsSchema.parse(answer)))
      // An older Quibo cannot say; the rows then show what the engine knows.
      .catch(() => {})
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Where pull requests can be tried, by their address. Keeps the given ones up to date. */
export function usePullRequestPreviews(prUrls: readonly string[]): Previews {
  // A string, so rows built again for the same pull requests ask nothing.
  const wanted = [...new Set(prUrls)].sort().join(' ')
  useEffect(() => {
    if (!wanted) {
      return
    }
    const run = (): void => read(wanted.split(' '))
    run()
    return installWindowVisibilityInterval({
      run,
      intervalMs: POLL_MS,
      slowWhileUnfocused: true
    })
  }, [wanted])
  return useSyncExternalStore(subscribe, () => known)
}
