import type React from 'react'
import { LoaderCircle, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  parseQuiboPullRequestUrl,
  type QuiboPullRequestRef,
  type QuiboTicketChanges
} from '../../../../shared/quibo/ticket-changes'
import { changedLines } from '../../../../shared/quibo/ticket-file-kinds'
import { TicketDiagramCard } from './TicketDiagramCard'
import { linesLabel, TicketFiles } from './TicketFiles'
import type { TicketChangesState } from './use-ticket-changes'

const shortOid = (oid: string): string => oid.slice(0, 7)

function Notice({
  tone = 'plain',
  title,
  detail
}: {
  tone?: 'plain' | 'warning' | 'error'
  title: string
  detail?: string
}): React.JSX.Element {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-md border px-3 py-2 text-xs',
        tone === 'warning'
          ? 'border-status-warning-border bg-status-warning-background'
          : 'border-border bg-card'
      )}
    >
      <div className={cn('font-medium', tone === 'error' && 'text-destructive')}>{title}</div>
      {detail ? <div className="mt-0.5 break-words text-muted-foreground">{detail}</div> : null}
    </div>
  )
}

function nothingToCompareDetail(
  reason: Extract<QuiboTicketChanges, { status: 'nothing-to-compare' }>['reason'],
  t: Translate
): string {
  switch (reason) {
    case 'no-git':
      return t('quibo.ticket.changes.noGit', 'This ticket’s folder is not a Git repository.')
    case 'no-branch':
      return t(
        'quibo.ticket.changes.noBranch',
        'This ticket has no open workspace and no pull request on GitHub.'
      )
    case 'no-base':
      return t('quibo.ticket.changes.noBase', 'Quibo found no base branch to compare with.')
  }
}

function ChangesNotice({ changes }: { changes: QuiboTicketChanges }): React.JSX.Element | null {
  const t = useTranslate()
  switch (changes.status) {
    case 'ready':
      return changes.files.length > 0 ? null : (
        <Notice
          title={t('quibo.ticket.changes.nothing', 'There is nothing to compare')}
          detail={t('quibo.ticket.changes.noFiles', 'The branch has no committed changes yet.')}
        />
      )
    case 'nothing-to-compare':
      return (
        <Notice
          title={t('quibo.ticket.changes.nothing', 'There is nothing to compare')}
          detail={nothingToCompareDetail(changes.reason, t)}
        />
      )
    case 'needs-update':
      return (
        <Notice
          title={t('quibo.ticket.changes.needsUpdate', 'This computer needs a newer version')}
          detail={t(
            'quibo.ticket.changes.needsUpdateHint',
            'Quibo on that computer cannot compare a ticket’s changes yet. Update it to see them.'
          )}
        />
      )
    case 'unavailable':
      return (
        <Notice
          tone="error"
          title={t('quibo.ticket.changes.unavailable', 'Could not read the changes')}
          detail={changes.error}
        />
      )
  }
}

function PostToPullRequest({
  pull,
  state,
  onOpenUrl
}: {
  pull: QuiboPullRequestRef
  state: Pick<TicketChangesState, 'running' | 'posting' | 'posted' | 'post'>
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { running, posting, posted, post } = state
  const place = `${pull.owner}/${pull.repo} #${pull.number}`
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" disabled={posting || running} onClick={post}>
          {posting ? <LoaderCircle className="animate-spin" /> : <MessageSquare />}
          {posting
            ? t('quibo.ticket.changes.posting', 'Posting to {{place}}…', { place })
            : t('quibo.ticket.changes.post', 'Post to {{place}}', { place })}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t(
            'quibo.ticket.changes.postHint',
            'Posts the three diagrams as one comment. Posting again updates that comment.'
          )}
        </span>
      </div>
      {posted?.ok ? (
        <p role="status" className="text-xs">
          {posted.updated
            ? t('quibo.ticket.changes.postUpdated', 'Comment updated.')
            : t('quibo.ticket.changes.postAdded', 'Comment posted.')}{' '}
          <Button variant="link" size="inlineText" onClick={() => onOpenUrl(posted.url)}>
            {t('quibo.ticket.changes.openComment', 'Open comment')}
          </Button>
        </p>
      ) : posted ? (
        <Notice
          tone="error"
          title={t('quibo.ticket.changes.postFailed', 'Could not post to {{place}}', { place })}
          detail={posted.error}
        />
      ) : null}
    </section>
  )
}

/** What a ticket's change does: its diagrams first, then every file and its lines. */
export function TicketChangesView({
  state,
  prUrl,
  onOpenUrl
}: {
  state: TicketChangesState
  prUrl: string | null
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { changes, diagrams: known, running, readPatch } = state
  if (!changes) {
    return (
      <div className="p-4">
        <DelayedLoadingStatus label={t('quibo.ticket.changes.loading', 'Reading the changes…')} />
      </div>
    )
  }
  const ready = changes.status === 'ready' && changes.files.length > 0 ? changes : null
  const diagrams = known?.diagrams ?? null
  const picked = new Set(diagrams?.places?.map(({ path }) => path))
  const worthReading = ready?.files.filter(({ path }) => picked.has(path)) ?? []
  const failed = !running && known?.run.state === 'failed' ? known.run.error : null
  const pull = parseQuiboPullRequestUrl(prUrl)
  const commit = ready && { commit: shortOid(ready.headOid), base: ready.base }
  return (
    <div data-testid="quibo-ticket-changes" className="@container flex flex-col gap-5 p-4">
      <ChangesNotice changes={changes} />
      {ready && commit ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm">
            <span className="font-medium">{linesLabel(changedLines(ready.files), t)}</span>{' '}
            {t('quibo.ticket.changes.inFiles', 'in {{count}} files', {
              count: ready.files.length,
              defaultValue_one: 'in {{count}} file'
            })}
            {worthReading.length > 0
              ? `. ${t('quibo.ticket.changes.worthCount', 'Worth reading: {{lines}} of them.', {
                  lines: changedLines(worthReading)
                })}`
              : null}
          </p>
          {diagrams?.summary ? (
            <p className="text-sm break-words text-muted-foreground">{diagrams.summary}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {ready.source === 'workspace'
              ? t(
                  'quibo.ticket.changes.fromWorkspace',
                  'Workspace branch at commit {{commit}}, compared with {{base}}',
                  commit
                )
              : t(
                  'quibo.ticket.changes.fromPullRequest',
                  'Pull request at commit {{commit}}, compared with {{base}}',
                  commit
                )}
          </p>
        </div>
      ) : null}
      {failed !== null ? (
        <Notice
          tone="error"
          title={t('quibo.ticket.changes.failed', 'The agent could not make the diagrams')}
          detail={failed}
        />
      ) : null}
      <div className="flex min-w-0 flex-col gap-5 @4xl:flex-row @4xl:items-start">
        {ready || diagrams ? (
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <TicketDiagramCard ready={ready} state={state} />
            {diagrams && pull ? (
              <PostToPullRequest pull={pull} state={state} onOpenUrl={onOpenUrl} />
            ) : null}
          </div>
        ) : null}
        {ready ? (
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <TicketFiles
              files={ready.files}
              places={diagrams?.places ?? []}
              scope={`${prUrl ?? ''} ${diagrams?.headOid ?? ''}`}
              reader={{ readPatch, headOid: ready.headOid, prUrl: pull ? prUrl : null, onOpenUrl }}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
