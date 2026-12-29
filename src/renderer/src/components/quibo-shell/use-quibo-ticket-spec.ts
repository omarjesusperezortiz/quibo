import { useEffect, useMemo, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { QuiboTicketSpec } from '../../../../shared/quibo/ticket-spec'
import { getTicketSpecRpc } from '../quibo-tickets/ticket-changes-client'
import type { TicketChangesQuestion } from '../quibo-tickets/use-ticket-changes'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { ticketSpec } from './quibo-ticket-links'

const POLL_MS = 60_000
const GITHUB_TREE = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/tree\//

export type QuiboShownSpec =
  | Extract<QuiboTicketSpec, { status: 'ready' }>
  /** The ticket names a page elsewhere. */
  | { status: 'link'; url: string }
  | Extract<QuiboTicketSpec, { status: 'needs-update' | 'unavailable' }>

/** The spec, plan or brief of the ticket. Null while it is read, or when it has none. */
export function useQuiboTicketSpec(
  question: TicketChangesQuestion | null,
  row: QuiboPipelineRow | null,
  body: string
): QuiboShownSpec | null {
  const named = useMemo(() => ticketSpec(body), [body])
  const link = named && 'url' in named ? named.url : null
  const file = named && 'file' in named ? named.file : null
  const branch = row?.branch ?? null
  const repo = GITHUB_TREE.exec(row?.branchUrl ?? '')?.[1] ?? null
  const environmentId = question?.environmentId ?? null
  const workspaceId = question?.workspaceId ?? null
  const prUrl = question?.prUrl ?? null
  const asks = question !== null && !link && Boolean(workspaceId || prUrl || repo)
  const key = JSON.stringify([environmentId, workspaceId, prUrl, repo, branch, file])
  const [read, setRead] = useState<{ key: string; spec: QuiboTicketSpec } | null>(null)

  useEffect(() => {
    if (!asks) {
      return
    }
    let current = true
    const run = (): void => {
      void getTicketSpecRpc(
        environmentId ? { kind: 'environment', environmentId } : { kind: 'local' },
        { workspaceId, prUrl, file, branch: repo && branch ? { repo, name: branch } : null }
      ).then((spec) => {
        if (current) {
          // A failed read keeps the document on screen.
          setRead((last) =>
            spec.status === 'unavailable' && last?.key === key && last.spec.status === 'ready'
              ? last
              : { key, spec }
          )
        }
      })
    }
    run()
    const stop = installWindowVisibilityInterval({
      run,
      intervalMs: POLL_MS,
      slowWhileUnfocused: true
    })
    return () => {
      current = false
      stop()
    }
  }, [asks, key, environmentId, workspaceId, prUrl, repo, branch, file])

  if (link) {
    return { status: 'link', url: link }
  }
  const spec = asks && read?.key === key ? read.spec : null
  if (!spec || spec.status === 'none') {
    return null
  }
  // Without a named file nobody knows that there is a spec, so a failed read is no news.
  return spec.status === 'ready' || file ? spec : null
}
