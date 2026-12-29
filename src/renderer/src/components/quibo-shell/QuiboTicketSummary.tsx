import type React from 'react'
import { useState } from 'react'
import { GitMerge, Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboTicketSteps } from '../../../../shared/quibo/ticket-steps'
import { QuiboLinkedTickets } from './QuiboLinkedTickets'
import { QuiboMergeDialog } from './QuiboMergeDialog'
import { PipelineGap } from './QuiboPipelineCells'
import { checksLabel } from './QuiboPipelinePullRequestMenu'
import {
  ciCell,
  mergedCell,
  reviewCell,
  StatusText,
  type QuiboPipelineRowActions
} from './QuiboPipelineRow'
import { QuiboTicketAgents, type QuiboStandingAgents } from './QuiboTicketAgents'
import type { QuiboNotionCard } from './QuiboTicketDescription'
import { QuiboTicketCard, QuiboTicketPill, QuiboTicketSection } from './QuiboTicketSection'
import { QuiboTicketStage } from './QuiboTicketStage'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import {
  mergeablePullRequests,
  rowPullRequests,
  type QuiboRowPullRequest
} from './quibo-row-pull-requests'
import type { QuiboSourcedTicket } from './quibo-work-items'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'

function PullRequestCard({
  pull,
  gaps,
  onOpenUrl
}: {
  pull: QuiboRowPullRequest
  gaps: QuiboPipelineRow['gaps'] | null
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const { label, repo, url, checksUrl, state, ci, checks, review, previews } = pull
  const t = useTranslate()
  const [merging, setMerging] = useState(false)
  const [toMerge] = mergeablePullRequests([pull])
  const link = (target: string | null, content: React.ReactNode): React.ReactNode =>
    target ? (
      <Button variant="link" size="inlineText" onClick={() => onOpenUrl(target)}>
        {content}
      </Button>
    ) : (
      content
    )
  const checked = ciCell(ci, t)
  const reviewed = reviewCell(review, t)
  return (
    <QuiboTicketCard>
      <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono font-medium">{link(url, label)}</span>
        {repo ? <span className="truncate text-muted-foreground">{repo}</span> : null}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <QuiboTicketPill>
          {state ? (
            <StatusText cell={mergedCell(state, t)} />
          ) : (
            <span className="text-muted-foreground">
              {t('quibo.shell.factory.prStateUnknown', 'State not known')}
            </span>
          )}
        </QuiboTicketPill>
        {checked || gaps ? (
          <QuiboTicketPill>
            <span className="text-muted-foreground">{t('quibo.shell.factory.columnCi', 'CI')}</span>
            {link(
              checksUrl,
              checked ? (
                <StatusText
                  cell={{ ...checked, label: checksLabel({ ci, checks }, t) ?? checked.label }}
                />
              ) : (
                <PipelineGap gap={gaps?.ci ?? null} />
              )
            )}
          </QuiboTicketPill>
        ) : null}
        {reviewed || gaps ? (
          <QuiboTicketPill>
            <span className="text-muted-foreground">
              {t('quibo.shell.factory.columnReview', 'Review')}
            </span>
            {reviewed ? <StatusText cell={reviewed} /> : <PipelineGap gap={gaps?.review ?? null} />}
          </QuiboTicketPill>
        ) : null}
        {previews.map((preview) => (
          <Button
            key={preview.url}
            variant="outline"
            size="xs"
            className="max-w-full"
            title={preview.url}
            onClick={() => onOpenUrl(preview.url)}
          >
            <Globe />
            <span className="truncate">
              {previews.length > 1 && preview.name
                ? preview.name
                : t('quibo.shell.factory.openPreview', 'Preview')}
            </span>
          </Button>
        ))}
        {toMerge ? (
          <Button variant="outline" size="xs" onClick={() => setMerging(true)}>
            <GitMerge />
            {t('quibo.shell.merge.how', 'How it merges')}
          </Button>
        ) : null}
        {toMerge && merging ? (
          <QuiboMergeDialog
            target={toMerge}
            onOpenUrl={onOpenUrl}
            onClose={() => setMerging(false)}
          />
        ) : null}
      </div>
    </QuiboTicketCard>
  )
}

function PullRequests({
  detail: { row },
  onOpenUrl
}: { detail: QuiboDrawerTicket } & Pick<QuiboPipelineRowActions, 'onOpenUrl'>): React.JSX.Element {
  const t = useTranslate()
  const pulls = row ? rowPullRequests(row) : []
  return (
    <QuiboTicketSection
      id="pull-requests"
      title={t('quibo.shell.drawer.pullRequests', 'Pull requests')}
      count={pulls.length > 1 ? pulls.length : undefined}
    >
      {pulls.map((pull) => (
        <PullRequestCard
          key={pull.key}
          pull={pull}
          gaps={pull.key === row?.key ? row.gaps : null}
          onOpenUrl={onOpenUrl}
        />
      ))}
      {pulls.length === 0 ? <PipelineGap gap={row?.gaps.pr ?? null} /> : null}
    </QuiboTicketSection>
  )
}

/** What the drawer shows before it is expanded. */
export function QuiboTicketSummary({
  detail,
  steps,
  messages,
  cloudSessions,
  spec,
  card,
  agents,
  onOpenTicket,
  onOpenWorkflow,
  ...actions
}: {
  detail: QuiboDrawerTicket
  steps: QuiboTicketSteps | null
  messages: React.ReactNode
  cloudSessions: React.ReactNode
  spec: React.ReactNode
  card: QuiboNotionCard | null
  agents: QuiboStandingAgents
  onOpenTicket: (ticket: QuiboSourcedTicket) => void
  onOpenWorkflow: (ticket: QuiboSourcedTicket) => void
} & QuiboPipelineRowActions): React.JSX.Element {
  return (
    <>
      {spec}
      <QuiboTicketStage
        detail={detail}
        steps={steps}
        onOpenWorkflow={onOpenWorkflow}
        notionTask={card ? (card.result?.ok ? card.result.task : card.task) : null}
      />
      {detail.ticket ? (
        <>
          {messages}
          <PullRequests detail={detail} onOpenUrl={actions.onOpenUrl} />
          <QuiboLinkedTickets
            linked={detail.linked}
            onOpenTicket={onOpenTicket}
            onOpenUrl={actions.onOpenUrl}
          />
          <QuiboTicketAgents detail={detail} agents={agents} {...actions} />
          {cloudSessions}
        </>
      ) : null}
    </>
  )
}
