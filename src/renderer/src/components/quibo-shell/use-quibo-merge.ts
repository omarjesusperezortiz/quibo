import { useCallback, useEffect, useState } from 'react'
import {
  QuiboMergeResultSchema,
  QuiboMergeStateSchema,
  type QuiboMergeResult,
  type QuiboMergeState
} from '../../../../shared/quibo/pull-request-merge'
import type { QuiboMergePullRequestArgs } from '../../../../shared/rpc-contract/quibo/merge-params'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

// This computer's GitHub login merges, wherever the ticket's engine runs.
const HERE = { kind: 'local' } as const

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

async function readState(prUrl: string): Promise<QuiboMergeState> {
  try {
    return QuiboMergeStateSchema.parse(
      await callRuntimeRpc<unknown>(HERE, 'quibo.getMergeState', { prUrl }, { timeoutMs: 45_000 })
    )
  } catch (error) {
    return hasRuntimeRpcErrorCode(error, 'method_not_found')
      ? { status: 'needs-update' }
      : { status: 'unavailable', error: errorText(error) }
  }
}

async function send(args: QuiboMergePullRequestArgs): Promise<QuiboMergeResult> {
  try {
    return QuiboMergeResultSchema.parse(
      await callRuntimeRpc<unknown>(HERE, 'quibo.mergePullRequest', args, { timeoutMs: 75_000 })
    )
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}

/** What GitHub says about merging the pull request, read again after every change. */
export function useQuiboMerge(prUrl: string): {
  /** Null until the first answer. */
  state: QuiboMergeState | null
  busy: boolean
  problem: string | null
  refresh: () => Promise<void>
  merge: (args: Omit<QuiboMergePullRequestArgs, 'prUrl'>) => Promise<boolean>
} {
  const [state, setState] = useState<QuiboMergeState | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const refresh = useCallback(async () => setState(await readState(prUrl)), [prUrl])
  useEffect(() => {
    let live = true
    void readState(prUrl).then((next) => live && setState(next))
    return () => {
      live = false
    }
  }, [prUrl])
  return {
    state,
    busy,
    problem,
    refresh,
    merge: async (args) => {
      setBusy(true)
      setProblem(null)
      const result = await send({ ...args, prUrl })
      setProblem(result.ok ? null : result.error)
      await refresh()
      setBusy(false)
      return result.ok
    }
  }
}
